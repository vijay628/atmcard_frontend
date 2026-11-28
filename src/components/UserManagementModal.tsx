// src/components/UserManagementModal.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { API_URL } from '../config/api';
import { getAuthHeaders } from '../utils/sessionManager';

interface UserItem {
  _id: string;
  username: string;
  name: string;
  role: 'admin' | 'user';
  isActive: boolean;
}

interface UserManagementModalProps {
  visible: boolean;
  onClose: () => void;
  currentUsername: string;
  onOperation?: () => void;
  onSessionExpired?: (msg: string) => void;
}

export default function UserManagementModal({
  visible,
  onClose,
  currentUsername,
  onOperation,
  onSessionExpired,
}: UserManagementModalProps) {
  const [activeTab, setActiveTab] = useState<'LIST' | 'CREATE'>('LIST');
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [newUsername, setNewUsername] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<'user' | 'admin'>('user');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPwd, setShowNewPwd] = useState(false);

  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');

  useEffect(() => {
    if (visible) {
      setFeedback(null);
      setResettingUserId(null);
      setResetPasswordValue('');
      fetchUsers();
    }
  }, [visible]);

  const checkUnauthorized = (response: Response, data: any) => {
    if (response.status === 401) {
      onClose();
      onSessionExpired?.(data?.error || 'Session expired. Please sign in again.');
      return true;
    }
    return false;
  };

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/users`, {
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (checkUnauthorized(response, data)) return;
      if (!response.ok) {
        setFeedback({ type: 'error', text: data.error || 'Failed to load users.' });
        return;
      }
      setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error fetching users:', err);
      setFeedback({ type: 'error', text: 'Network error while fetching users.' });
    } finally {
      setLoading(false);
    }
  };

  const handleCreateUser = async () => {
    const cleanUser = newUsername.trim().toLowerCase();
    const cleanName = newName.trim();

    if (!cleanUser || !cleanName) {
      setFeedback({ type: 'error', text: 'Username and Display Name are required.' });
      return;
    }
    if (/\s/.test(cleanUser)) {
      setFeedback({ type: 'error', text: 'Username cannot contain spaces.' });
      return;
    }
    if (newPassword.length < 6) {
      setFeedback({ type: 'error', text: 'Password must be at least 6 characters.' });
      return;
    }

    setFeedback(null);
    try {
      const response = await fetch(`${API_URL}/users`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          username: cleanUser,
          name: cleanName,
          role: newRole,
          password: newPassword,
        }),
      });
      const data = await response.json();
      if (checkUnauthorized(response, data)) return;
      if (!response.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not create user.' });
        return;
      }

      onOperation?.();
      setNewUsername('');
      setNewName('');
      setNewPassword('');
      setNewRole('user');
      setFeedback({
        type: 'success',
        text: `Account "${data.username}" (${data.role === 'admin' ? 'Admin' : 'Staff'}) created.`,
      });
      setActiveTab('LIST');
      fetchUsers();
    } catch (err) {
      console.error('Error creating user:', err);
      setFeedback({ type: 'error', text: 'Network error while creating user.' });
    }
  };

  const handleToggleStatus = async (user: UserItem) => {
    const nextStatus = !user.isActive;
    const actionLabel = nextStatus ? 'enable' : 'disable';

    const confirmed =
      Platform.OS === 'web'
        ? window.confirm(
            `${nextStatus ? 'Enable' : 'Disable'} account "${user.username}"?${
              !nextStatus ? ' Any active sessions for this user will be logged out immediately.' : ''
            }`
          )
        : true;

    if (!confirmed) return;

    setFeedback(null);
    try {
      const response = await fetch(`${API_URL}/users/${user._id}/status`, {
        method: 'PATCH',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ isActive: nextStatus }),
      });
      const data = await response.json();
      if (checkUnauthorized(response, data)) return;
      if (!response.ok) {
        setFeedback({ type: 'error', text: data.error || `Failed to ${actionLabel} user.` });
        return;
      }

      onOperation?.();
      setFeedback({
        type: 'success',
        text: `User "${user.username}" is now ${nextStatus ? 'Active' : 'Disabled'}.`,
      });
      fetchUsers();
    } catch (err) {
      console.error('Toggle status error:', err);
      setFeedback({ type: 'error', text: 'Network error while updating user status.' });
    }
  };

  const handleResetPassword = async (user: UserItem) => {
    if (resetPasswordValue.length < 6) {
      setFeedback({ type: 'error', text: 'New password must be at least 6 characters.' });
      return;
    }

    setFeedback(null);
    try {
      const response = await fetch(`${API_URL}/users/${user._id}/reset-password`, {
        method: 'PATCH',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ newPassword: resetPasswordValue }),
      });
      const data = await response.json();
      if (checkUnauthorized(response, data)) return;
      if (!response.ok) {
        setFeedback({ type: 'error', text: data.error || 'Password reset failed.' });
        return;
      }

      onOperation?.();
      setResettingUserId(null);
      setResetPasswordValue('');
      setFeedback({
        type: 'success',
        text: data.message || `Password updated for "${user.username}".`,
      });
    } catch (err) {
      console.error('Reset password error:', err);
      setFeedback({ type: 'error', text: 'Network error while resetting password.' });
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent={true}>
      <View style={styles.overlay}>
        <View style={styles.modalBox}>
          {/* HEADER */}
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.title}>UCARD - User Management</Text>
              <Text style={styles.subtitle}>Manage branch staff & admin credentials</Text>
            </View>
            <TouchableOpacity style={styles.closeIconBtn} onPress={onClose}>
              <Text style={styles.closeIconText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* TABS */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'LIST' && styles.tabBtnActive]}
              onPress={() => {
                setActiveTab('LIST');
                setFeedback(null);
              }}
            >
              <Text style={[styles.tabText, activeTab === 'LIST' && styles.tabTextActive]}>
                All Users ({users.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'CREATE' && styles.tabBtnActive]}
              onPress={() => {
                setActiveTab('CREATE');
                setFeedback(null);
              }}
            >
              <Text style={[styles.tabText, activeTab === 'CREATE' && styles.tabTextActive]}>
                + Create User
              </Text>
            </TouchableOpacity>
          </View>

          {/* FEEDBACK BANNER */}
          {feedback && (
            <View
              style={[
                styles.feedbackBanner,
                feedback.type === 'error' ? styles.feedbackError : styles.feedbackSuccess,
              ]}
            >
              <Text
                style={[
                  styles.feedbackText,
                  feedback.type === 'error' ? styles.feedbackTextError : styles.feedbackTextSuccess,
                ]}
              >
                {feedback.text}
              </Text>
            </View>
          )}

          {/* TAB 1: USER LIST */}
          {activeTab === 'LIST' ? (
            <ScrollView style={styles.listScroll}>
              {loading ? (
                <ActivityIndicator size="small" color="#002060" style={{ marginVertical: 25 }} />
              ) : users.length === 0 ? (
                <Text style={styles.emptyText}>No users found in database.</Text>
              ) : (
                users.map((user) => {
                  const isSelf = user.username === currentUsername;
                  const isResetOpen = resettingUserId === user._id;

                  return (
                    <View
                      key={user._id}
                      style={[styles.userCard, !user.isActive && styles.userCardDisabled]}
                    >
                      <View style={styles.userTopRow}>
                        <View style={{ flex: 1 }}>
                          <View style={styles.userNameRow}>
                            <Text style={styles.userName}>{user.name}</Text>
                            {isSelf && <Text style={styles.selfTag}>(You)</Text>}
                          </View>
                          <Text style={styles.userHandle}>@{user.username}</Text>
                        </View>

                        <View style={styles.badgeGroup}>
                          <Text
                            style={[
                              styles.badge,
                              user.role === 'admin' ? styles.badgeAdmin : styles.badgeStaff,
                            ]}
                          >
                            {user.role === 'admin' ? 'ADMIN' : 'STAFF'}
                          </Text>
                          <Text
                            style={[
                              styles.badge,
                              user.isActive ? styles.badgeActive : styles.badgeInactive,
                            ]}
                          >
                            {user.isActive ? 'Active' : 'Disabled'}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.userActionsRow}>
                        <TouchableOpacity
                          style={styles.resetToggleBtn}
                          onPress={() => {
                            if (isResetOpen) {
                              setResettingUserId(null);
                              setResetPasswordValue('');
                            } else {
                              setResettingUserId(user._id);
                              setResetPasswordValue('');
                            }
                          }}
                        >
                          <Text style={styles.resetToggleBtnText}>
                            {isResetOpen ? 'Cancel Reset' : 'Reset Password'}
                          </Text>
                        </TouchableOpacity>

                        {!isSelf && (
                          <TouchableOpacity
                            style={[
                              styles.statusBtn,
                              user.isActive ? styles.disableBtn : styles.enableBtn,
                            ]}
                            onPress={() => handleToggleStatus(user)}
                          >
                            <Text style={styles.statusBtnText}>
                              {user.isActive ? 'Disable Account' : 'Enable Account'}
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      {isResetOpen && (
                        <View style={styles.resetBox}>
                          <TextInput
                            style={styles.resetInput}
                            placeholder="New password (min 6 chars)"
                            placeholderTextColor="#94a3b8"
                            secureTextEntry
                            value={resetPasswordValue}
                            onChangeText={setResetPasswordValue}
                            onSubmitEditing={() => handleResetPassword(user)}
                          />
                          <TouchableOpacity
                            style={styles.savePwdBtn}
                            onPress={() => handleResetPassword(user)}
                          >
                            <Text style={styles.savePwdBtnText}>Save</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </ScrollView>
          ) : (
            /* TAB 2: CREATE NEW USER */
            <ScrollView style={styles.formScroll}>
              <Text style={styles.label}>Username (Login ID)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. staff2 or officer1"
                placeholderTextColor="#94a3b8"
                autoCapitalize="none"
                autoCorrect={false}
                value={newUsername}
                onChangeText={setNewUsername}
              />

              <Text style={styles.label}>Display Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Counter Staff 2"
                placeholderTextColor="#94a3b8"
                value={newName}
                onChangeText={setNewName}
              />

              <Text style={styles.label}>Access Role</Text>
              <View style={styles.roleRow}>
                <TouchableOpacity
                  style={[styles.roleOption, newRole === 'user' && styles.roleOptionActive]}
                  onPress={() => setNewRole('user')}
                >
                  <Text
                    style={[
                      styles.roleOptionText,
                      newRole === 'user' && styles.roleOptionTextActive,
                    ]}
                  >
                    Counter Staff (Verified Only)
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.roleOption, newRole === 'admin' && styles.roleOptionActive]}
                  onPress={() => setNewRole('admin')}
                >
                  <Text
                    style={[
                      styles.roleOptionText,
                      newRole === 'admin' && styles.roleOptionTextActive,
                    ]}
                  >
                    Admin (Full Control)
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.label}>Password (Min 6 Characters)</Text>
              <View style={styles.passwordWrap}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder="Enter strong password"
                  placeholderTextColor="#94a3b8"
                  secureTextEntry={!showNewPwd}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  onSubmitEditing={handleCreateUser}
                />
                <TouchableOpacity
                  style={styles.showPwdBtn}
                  onPress={() => setShowNewPwd((p) => !p)}
                >
                  <Text style={styles.showPwdText}>{showNewPwd ? 'Hide' : 'Show'}</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.createBtn} onPress={handleCreateUser}>
                <Text style={styles.createBtnText}>Create Account in Database</Text>
              </TouchableOpacity>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalBox: {
    backgroundColor: '#ffffff',
    width: '100%',
    maxWidth: 560,
    maxHeight: '88%',
    borderRadius: 14,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  title: { fontSize: 19, fontWeight: 'bold', color: '#002060' },
  subtitle: { fontSize: 12, color: '#64748b', marginTop: 2 },
  closeIconBtn: {
    backgroundColor: '#e2e8f0',
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeIconText: { fontSize: 14, fontWeight: 'bold', color: '#334155' },

  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#eef2f7',
    borderRadius: 8,
    padding: 4,
    marginBottom: 14,
    gap: 6,
  },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 6, alignItems: 'center' },
  tabBtnActive: { backgroundColor: '#002060' },
  tabText: { fontSize: 13, fontWeight: 'bold', color: '#475569' },
  tabTextActive: { color: '#ffffff' },

  feedbackBanner: { padding: 10, borderRadius: 8, borderWidth: 1, marginBottom: 12 },
  feedbackSuccess: { backgroundColor: '#d4edda', borderColor: '#c3e6cb' },
  feedbackError: { backgroundColor: '#fdecea', borderColor: '#f5c2c7' },
  feedbackText: { fontSize: 12, fontWeight: 'bold', textAlign: 'center' },
  feedbackTextSuccess: { color: '#155724' },
  feedbackTextError: { color: '#842029' },

  listScroll: { maxHeight: 420 },
  emptyText: { textAlign: 'center', color: '#64748b', padding: 24 },

  userCard: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#dce3ee',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
  },
  userCardDisabled: { opacity: 0.7, backgroundColor: '#f1f5f9' },
  userTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  userNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  userName: { fontSize: 15, fontWeight: 'bold', color: '#002060' },
  selfTag: { fontSize: 11, fontWeight: 'bold', color: '#f16623' },
  userHandle: { fontSize: 12, color: '#64748b', marginTop: 2 },

  badgeGroup: { flexDirection: 'row', gap: 6 },
  badge: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 12,
    fontSize: 10,
    fontWeight: 'bold',
    overflow: 'hidden',
  },
  badgeAdmin: { backgroundColor: '#002060', color: '#ffffff' },
  badgeStaff: { backgroundColor: '#ffedd5', color: '#c2410c' },
  badgeActive: { backgroundColor: '#d4edda', color: '#155724' },
  badgeInactive: { backgroundColor: '#e2e8f0', color: '#475569' },

  userActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  resetToggleBtn: {
    backgroundColor: '#e2e8f0',
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 6,
  },
  resetToggleBtnText: { fontSize: 12, fontWeight: 'bold', color: '#1e293b' },
  statusBtn: { paddingVertical: 6, paddingHorizontal: 11, borderRadius: 6 },
  disableBtn: { backgroundColor: '#dc3545' },
  enableBtn: { backgroundColor: '#198754' },
  statusBtnText: { fontSize: 12, fontWeight: 'bold', color: '#ffffff' },

  resetBox: { flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center' },
  resetInput: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0f172a',
  },
  savePwdBtn: {
    backgroundColor: '#002060',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 6,
  },
  savePwdBtnText: { color: '#ffffff', fontSize: 12, fontWeight: 'bold' },

  formScroll: { maxHeight: 420 },
  label: { fontSize: 13, fontWeight: 'bold', color: '#334155', marginBottom: 5, marginTop: 10 },
  input: {
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#f8fafc',
    color: '#0f172a',
  },
  roleRow: { flexDirection: 'row', gap: 8 },
  roleOption: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    backgroundColor: '#f8fafc',
  },
  roleOptionActive: { borderColor: '#002060', backgroundColor: '#e6f0ff' },
  roleOptionText: { fontSize: 12, fontWeight: 'bold', color: '#475569', textAlign: 'center' },
  roleOptionTextActive: { color: '#002060' },

  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    backgroundColor: '#f8fafc',
    paddingRight: 8,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
  },
  showPwdBtn: { paddingHorizontal: 8, paddingVertical: 6 },
  showPwdText: { fontSize: 12, fontWeight: 'bold', color: '#002060' },

  createBtn: {
    backgroundColor: '#f16623',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 18,
  },
  createBtnText: { color: '#ffffff', fontSize: 14, fontWeight: 'bold' },
});