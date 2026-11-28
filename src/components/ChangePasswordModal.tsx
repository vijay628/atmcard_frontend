// src/components/ChangePasswordModal.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { API_URL } from '../config/api';
import { getAuthHeaders } from '../utils/sessionManager';

interface ChangePasswordModalProps {
  visible: boolean;
  onClose: () => void;
  onOperation?: () => void;
  onSessionExpired?: (msg: string) => void;
}

export default function ChangePasswordModal({
  visible,
  onClose,
  onOperation,
  onSessionExpired,
}: ChangePasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (visible) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswords(false);
      setFeedback(null);
    }
  }, [visible]);

  const handleSubmit = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      return setFeedback({ type: 'error', text: 'All password fields are required.' });
    }
    if (newPassword.length < 6) {
      return setFeedback({ type: 'error', text: 'New password must be at least 6 characters.' });
    }
    if (newPassword !== confirmPassword) {
      return setFeedback({ type: 'error', text: 'New password and confirmation do not match.' });
    }
    if (newPassword === currentPassword) {
      return setFeedback({
        type: 'error',
        text: 'New password must be different from your current password.',
      });
    }

    setSaving(true);
    setFeedback(null);

    try {
      const response = await fetch(`${API_URL}/users/change-password`, {
        method: 'PATCH',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const data = await response.json();

      // 401 with "Current password is incorrect" should NOT log the user out
      if (response.status === 401 && !String(data?.error || '').toLowerCase().includes('current password')) {
        onClose();
        onSessionExpired?.(data?.error || 'Session expired. Please sign in again.');
        return;
      }

      if (!response.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not update password.' });
        return;
      }

      onOperation?.();
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({ type: 'success', text: data.message || 'Password updated successfully.' });
    } catch (err) {
      console.error('Change password error:', err);
      setFeedback({ type: 'error', text: 'Network error while updating password.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent={true}>
      <View style={styles.overlay}>
        <View style={styles.modalBox}>
          <Text style={styles.title}>Change My Password</Text>

          {feedback && (
            <View
              style={[
                styles.banner,
                feedback.type === 'error' ? styles.bannerError : styles.bannerSuccess,
              ]}
            >
              <Text
                style={[
                  styles.bannerText,
                  feedback.type === 'error' ? styles.bannerTextError : styles.bannerTextSuccess,
                ]}
              >
                {feedback.text}
              </Text>
            </View>
          )}

          <Text style={styles.label}>Current Password</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter current password"
            placeholderTextColor="#94a3b8"
            secureTextEntry={!showPasswords}
            value={currentPassword}
            onChangeText={setCurrentPassword}
          />

          <Text style={styles.label}>New Password (Min 6 Characters)</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter new password"
            placeholderTextColor="#94a3b8"
            secureTextEntry={!showPasswords}
            value={newPassword}
            onChangeText={setNewPassword}
          />

          <Text style={styles.label}>Confirm New Password</Text>
          <TextInput
            style={styles.input}
            placeholder="Re-enter new password"
            placeholderTextColor="#94a3b8"
            secureTextEntry={!showPasswords}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            onSubmitEditing={handleSubmit}
          />

          <TouchableOpacity
            style={styles.toggleRow}
            onPress={() => setShowPasswords((prev) => !prev)}
          >
            <Text style={styles.toggleText}>
              {showPasswords ? 'Hide Passwords' : 'Show Passwords'}
            </Text>
          </TouchableOpacity>

          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>Close</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.7 }]}
              onPress={handleSubmit}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.saveBtnText}>Update Password</Text>
              )}
            </TouchableOpacity>
          </View>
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
    maxWidth: 440,
    borderRadius: 14,
    padding: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 8,
  },
  title: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#002060',
    textAlign: 'center',
    marginBottom: 14,
  },
  banner: {
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 12,
  },
  bannerSuccess: { backgroundColor: '#d4edda', borderColor: '#c3e6cb' },
  bannerError: { backgroundColor: '#fdecea', borderColor: '#f5c2c7' },
  bannerText: { fontSize: 12, fontWeight: 'bold', textAlign: 'center' },
  bannerTextSuccess: { color: '#155724' },
  bannerTextError: { color: '#842029' },
  label: { fontSize: 13, fontWeight: 'bold', color: '#334155', marginBottom: 5, marginTop: 10 },
  input: {
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#f8fafc',
    color: '#0f172a',
  },
  toggleRow: { alignSelf: 'flex-end', marginTop: 8 },
  toggleText: { fontSize: 12, fontWeight: 'bold', color: '#002060' },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 20 },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#e2e8f0',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelBtnText: { color: '#334155', fontWeight: 'bold', fontSize: 14 },
  saveBtn: {
    flex: 1,
    backgroundColor: '#002060',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  saveBtnText: { color: '#ffffff', fontWeight: 'bold', fontSize: 14 },
});