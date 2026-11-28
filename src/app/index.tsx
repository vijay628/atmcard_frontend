// app/index.tsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import AdminDashboard from '../components/AdminDashboard';
import StaffDashboard from '../components/StaffDashboard';
import { API_URL } from '../config/api';
import {
  AuthUser,
  SESSION_DURATION_MS,
  IDLE_TIMEOUT_MS,
  saveSessionId,
  getSessionId,
  clearSessionId,
  getAuthHeaders,
  formatCountdown,
} from '../utils/sessionManager';

export default function Index() {
  const { width } = useWindowDimensions();

  const [isMounted, setIsMounted] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const isWideScreen = isMounted && width >= 860;

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [logoutNotice, setLogoutNotice] = useState('');

  const [idleRemainingMs, setIdleRemainingMs] = useState(IDLE_TIMEOUT_MS);
  const [sessionRemainingMs, setSessionRemainingMs] = useState(SESSION_DURATION_MS);

  const lastActivityRef = useRef<number>(0);
  const lastOperationRef = useRef<number>(0);
  const lastThrottleRef = useRef<number>(0);
  const lastServerHeartbeatRef = useRef<number>(0);
  const passwordInputRef = useRef<any>(null);

  const performLogout = useCallback(async (reason?: string, notifyServer = true) => {
    const token = getSessionId();
    clearSessionId();
    setCurrentUser(null);
    setPassword('');
    setLoginError('');
    setLogoutNotice(reason || '');

    if (notifyServer && token) {
      try {
        await fetch(`${API_URL}/logout`, {
          method: 'POST',
          headers: { 'x-session-id': token },
        });
      } catch {
        // Ignore network errors during logout cleanup
      }
    }
  }, []);

  // Validate stored sessionId against backend on initial mount
  useEffect(() => {
    setIsMounted(true);

    const restoreSessionFromServer = async () => {
      const token = getSessionId();
      if (!token) {
        setIsCheckingSession(false);
        return;
      }

      try {
        const response = await fetch(`${API_URL}/session/me`, {
          headers: { 'x-session-id': token },
        });
        const data = await response.json();

        if (!response.ok) {
          clearSessionId();
          setLogoutNotice(data.error || 'Session expired. Please sign in again.');
          return;
        }

        const now = Date.now();
        const idleLeft = data.idleRemainingMs ?? IDLE_TIMEOUT_MS;
        const sessionLeft = data.sessionRemainingMs ?? SESSION_DURATION_MS;

        lastActivityRef.current = now - (IDLE_TIMEOUT_MS - idleLeft);
        lastOperationRef.current = now - (SESSION_DURATION_MS - sessionLeft);
        lastServerHeartbeatRef.current = now;

        setIdleRemainingMs(idleLeft);
        setSessionRemainingMs(sessionLeft);
        setCurrentUser(data.user);
      } catch {
        clearSessionId();
      } finally {
        setIsCheckingSession(false);
      }
    };

    restoreSessionFromServer();
  }, []);

  // Resets 5-min idle timer locally and pings server at most once every 30s
  const recordActivity = useCallback(() => {
    if (!currentUser) return;
    const now = Date.now();
    if (now - lastThrottleRef.current < 1500) return;

    lastThrottleRef.current = now;
    lastActivityRef.current = now;
    setIdleRemainingMs(IDLE_TIMEOUT_MS);

    if (now - lastServerHeartbeatRef.current >= 30_000) {
      lastServerHeartbeatRef.current = now;
      fetch(`${API_URL}/session/activity`, {
        method: 'POST',
        headers: getAuthHeaders(),
      })
        .then(async (res) => {
          if (res.status === 401) {
            const data = await res.json().catch(() => ({}));
            performLogout(data.error || 'Session expired. Please sign in again.', false);
          }
        })
        .catch(() => {});
    }
  }, [currentUser, performLogout]);

  // Resets BOTH 15-min operation timer and 5-min idle timer (client + server)
  const recordOperation = useCallback(() => {
    if (!currentUser) return;
    const now = Date.now();

    lastActivityRef.current = now;
    lastOperationRef.current = now;
    lastThrottleRef.current = now;
    lastServerHeartbeatRef.current = now;
    setIdleRemainingMs(IDLE_TIMEOUT_MS);
    setSessionRemainingMs(SESSION_DURATION_MS);

    fetch(`${API_URL}/session/extend`, {
      method: 'POST',
      headers: getAuthHeaders(),
    })
      .then(async (res) => {
        if (res.status === 401) {
          const data = await res.json().catch(() => ({}));
          performLogout(data.error || 'Session expired. Please sign in again.', false);
        }
      })
      .catch(() => {});
  }, [currentUser, performLogout]);

  // Global web interaction listeners for 5-minute idle detection
  useEffect(() => {
    if (!currentUser || Platform.OS !== 'web' || typeof window === 'undefined') return;

    const events: (keyof WindowEventMap)[] = [
      'mousemove',
      'mousedown',
      'keydown',
      'scroll',
      'touchstart',
    ];
    events.forEach((evt) => window.addEventListener(evt, recordActivity, { passive: true }));

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, recordActivity));
    };
  }, [currentUser, recordActivity]);

  // 1-second watchdog checking both 5-min idle and 15-min operation timers
  useEffect(() => {
    if (!currentUser) return;

    const timer = setInterval(() => {
      const now = Date.now();
      const idleLeft = IDLE_TIMEOUT_MS - (now - lastActivityRef.current);
      const sessionLeft = SESSION_DURATION_MS - (now - lastOperationRef.current);

      if (idleLeft <= 0) {
        performLogout('Auto-logged out: No activity detected for 5 minutes.', true);
        return;
      }

      if (sessionLeft <= 0) {
        performLogout('Session expired: 15 minutes elapsed since your last operation.', true);
        return;
      }

      setIdleRemainingMs(idleLeft);
      setSessionRemainingMs(sessionLeft);
    }, 1000);

    return () => clearInterval(timer);
  }, [currentUser, performLogout]);

  const handleLogin = async () => {
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setLoginError('Please enter both username and password.');
      return;
    }

    setIsLoading(true);
    setLoginError('');
    setLogoutNotice('');

    try {
      const response = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanUser, password }),
      });

      const data = await response.json();
      if (!response.ok) {
        setLoginError(data.error || 'Invalid credentials. Please try again.');
        return;
      }

      const now = Date.now();
      lastActivityRef.current = now;
      lastOperationRef.current = now;
      lastServerHeartbeatRef.current = now;
      setIdleRemainingMs(IDLE_TIMEOUT_MS);
      setSessionRemainingMs(SESSION_DURATION_MS);

      saveSessionId(data.sessionId);
      setCurrentUser(data.user);
      setPassword('');
    } catch (error) {
      console.error('Login error:', error);
      setLoginError(`Unable to reach server at ${API_URL}. Make sure the backend is running.`);
    } finally {
      setIsLoading(false);
    }
  };

  if (isMounted && isCheckingSession) {
    return (
      <SafeAreaView style={styles.checkingContainer}>
        <ActivityIndicator size="large" color="#002060" />
        <Text style={styles.checkingText}>Verifying secure session...</Text>
      </SafeAreaView>
    );
  }

  // --- AUTHENTICATED DASHBOARD VIEW ---
  if (currentUser) {
    const showWarning = idleRemainingMs <= 60_000 || sessionRemainingMs <= 60_000;
    const sessionTimers = {
      idleText: formatCountdown(idleRemainingMs),
      sessionText: formatCountdown(sessionRemainingMs),
      isWarning: showWarning,
    };

    const DashboardComponent = currentUser.role === 'admin' ? AdminDashboard : StaffDashboard;

    return (
      <View
        style={{ flex: 1 }}
        onStartShouldSetResponderCapture={() => {
          recordActivity();
          return false;
        }}
      >
        {showWarning && (
          <View style={styles.warningBar}>
            <Text style={styles.warningBarText}>
              Security Notice: Auto-logout in{' '}
              {formatCountdown(Math.min(idleRemainingMs, sessionRemainingMs))}
            </Text>
            <TouchableOpacity style={styles.extendBtn} onPress={recordOperation}>
              <Text style={styles.extendBtnText}>Stay Signed In</Text>
            </TouchableOpacity>
          </View>
        )}

        <DashboardComponent
          currentUser={currentUser}
          onLogout={() => performLogout('You have signed out safely.', true)}
          onSessionExpired={(msg: string) =>
            performLogout(msg || 'Session expired. Please sign in again.', false)
          }
          onOperation={recordOperation}
          sessionTimers={sessionTimers}
        />
      </View>
    );
  }

  // --- MODERN RESPONSIVE LOGIN VIEW ---
  return (
    <SafeAreaView style={styles.loginSafeArea}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.loginScrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.loginShell, isWideScreen && styles.loginShellWide]}>
            {/* LEFT BRAND PANEL */}
            <View style={[styles.brandPanel, isWideScreen && styles.brandPanelWide]}>
              <View style={styles.logoRow}>
                <View style={styles.logoMark}>
                  <Text style={styles.logoMarkText}>B</Text>
                </View>
                <View>
                  <Text style={styles.bankName}>Bank of Baroda</Text>
                  <Text style={styles.bankTagline}>Branch Operations Portal</Text>
                </View>
              </View>

              <Text style={styles.heroTitle}>Debit Card Inventory & Delivery Register</Text>
              <Text style={styles.heroDescription}>
                Fast, audit-ready ATM card tracking with server-verified role controls, unique
                serial enforcement, and instant A4 register printing.
              </Text>

              <View style={styles.featureList}>
                <View style={styles.featureItem}>
                  <View style={styles.featureDot} />
                  <Text style={styles.featureText}>
                    Command-driven workflow (ACARD, MCARD, VCARD, UCARD, PCARD)
                  </Text>
                </View>
                <View style={styles.featureItem}>
                  <View style={styles.featureDot} />
                  <Text style={styles.featureText}>
                    Auto 90-day blocking & strict 10-digit mobile verification
                  </Text>
                </View>
                <View style={styles.featureItem}>
                  <View style={styles.featureDot} />
                  <Text style={styles.featureText}>
                    Server-enforced session: 5-min idle lock • 15-min rolling reset
                  </Text>
                </View>
              </View>
            </View>

            {/* RIGHT SIGN-IN CARD */}
            <View style={[styles.formPanel, isWideScreen && styles.formPanelWide]}>
              <View style={styles.formHeader}>
                <Text style={styles.formTitle}>Staff & Admin Sign In</Text>
                <Text style={styles.formSubtitle}>Enter your branch credentials to continue</Text>
              </View>

              {logoutNotice !== '' && (
                <View style={styles.noticeBanner}>
                  <Text style={styles.noticeBannerText}>{logoutNotice}</Text>
                </View>
              )}

              {loginError !== '' && (
                <View style={styles.errorBanner}>
                  <Text style={styles.errorBannerText}>{loginError}</Text>
                </View>
              )}

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>User ID</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="Enter username"
                  placeholderTextColor="#94a3b8"
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                  onSubmitEditing={() => passwordInputRef.current?.focus()}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Password</Text>
                <View style={styles.passwordWrapper}>
                  <TextInput
                    ref={passwordInputRef}
                    style={styles.passwordInput}
                    placeholder="Enter password"
                    placeholderTextColor="#94a3b8"
                    secureTextEntry={!showPassword}
                    value={password}
                    onChangeText={setPassword}
                    returnKeyType="done"
                    onSubmitEditing={handleLogin}
                  />
                  <TouchableOpacity
                    style={styles.togglePwdBtn}
                    onPress={() => setShowPassword((prev) => !prev)}
                  >
                    <Text style={styles.togglePwdText}>{showPassword ? 'Hide' : 'Show'}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.signInBtn, isLoading && styles.signInBtnDisabled]}
                onPress={handleLogin}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.signInBtnText}>Sign In Securely</Text>
                )}
              </TouchableOpacity>

              <View style={styles.securityFooter}>
                <Text style={styles.securityFooterTitle}>Session Security Policy</Text>
                <Text style={styles.securityFooterText}>
                  Authenticated via server-issued session tokens. Sessions remain active for 15
                  minutes with rolling reset on operations, and auto-lock after 5 minutes of
                  inactivity.
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  checkingContainer: {
    flex: 1,
    backgroundColor: '#e9eef6',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  checkingText: { color: '#002060', fontSize: 14, fontWeight: '600' },
  loginSafeArea: { flex: 1, backgroundColor: '#e9eef6' },
  loginScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  loginShell: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#d8e1ee',
    shadowColor: '#002060',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 6,
  },
  loginShellWide: { maxWidth: 920, flexDirection: 'row', minHeight: 520 },
  brandPanel: {
    backgroundColor: '#002060',
    padding: 26,
    justifyContent: 'center',
    borderBottomWidth: 4,
    borderBottomColor: '#f16623',
  },
  brandPanelWide: {
    flex: 1.05,
    padding: 40,
    borderBottomWidth: 0,
    borderRightWidth: 5,
    borderRightColor: '#f16623',
  },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 22 },
  logoMark: {
    width: 46,
    height: 46,
    borderRadius: 10,
    backgroundColor: '#f16623',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoMarkText: { color: '#ffffff', fontSize: 26, fontWeight: '900' },
  bankName: { color: '#ffffff', fontSize: 20, fontWeight: 'bold', letterSpacing: 0.3 },
  bankTagline: { color: '#ffb088', fontSize: 12, fontWeight: '600', marginTop: 2 },
  heroTitle: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: 'bold',
    lineHeight: 30,
    marginBottom: 10,
  },
  heroDescription: { color: '#cbd5e1', fontSize: 13, lineHeight: 20, marginBottom: 22 },
  featureList: { gap: 10 },
  featureItem: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  featureDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#f16623' },
  featureText: { color: '#e2e8f0', fontSize: 12, flex: 1 },
  formPanel: { padding: 26, justifyContent: 'center', backgroundColor: '#ffffff' },
  formPanelWide: { flex: 1, padding: 40 },
  formHeader: { marginBottom: 20 },
  formTitle: { fontSize: 22, fontWeight: 'bold', color: '#002060' },
  formSubtitle: { fontSize: 13, color: '#64748b', marginTop: 4 },
  noticeBanner: {
    backgroundColor: '#fff8e1',
    borderWidth: 1,
    borderColor: '#ffe082',
    borderRadius: 8,
    padding: 10,
    marginBottom: 16,
  },
  noticeBannerText: { color: '#856404', fontSize: 12, fontWeight: '600' },
  errorBanner: {
    backgroundColor: '#fdecea',
    borderWidth: 1,
    borderColor: '#f5c2c7',
    borderRadius: 8,
    padding: 10,
    marginBottom: 16,
  },
  errorBannerText: { color: '#842029', fontSize: 12, fontWeight: '600' },
  inputGroup: { marginBottom: 16 },
  inputLabel: { fontSize: 13, fontWeight: '700', color: '#1e293b', marginBottom: 6 },
  textInput: {
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  passwordWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    paddingRight: 8,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: '#0f172a',
  },
  togglePwdBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  togglePwdText: { color: '#002060', fontSize: 12, fontWeight: 'bold' },
  signInBtn: {
    backgroundColor: '#f16623',
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 6,
    shadowColor: '#f16623',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  signInBtnDisabled: { opacity: 0.7 },
  signInBtnText: { color: '#ffffff', fontSize: 15, fontWeight: 'bold', letterSpacing: 0.3 },
  securityFooter: {
    marginTop: 22,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  securityFooterTitle: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#002060',
    marginBottom: 3,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  securityFooterText: { fontSize: 11, color: '#64748b', lineHeight: 16 },
  warningBar: {
    backgroundColor: '#dc3545',
    paddingVertical: 8,
    paddingHorizontal: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  warningBarText: { color: '#ffffff', fontSize: 13, fontWeight: 'bold' },
  extendBtn: {
    backgroundColor: '#ffffff',
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  extendBtnText: { color: '#dc3545', fontSize: 12, fontWeight: 'bold' },
});