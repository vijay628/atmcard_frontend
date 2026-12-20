// src/components/StaffDashboard.tsx
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Platform,
  Modal,
  TextInput,
  ScrollView,
} from 'react-native';
import { API_URL } from '../config/api';
import { printAtmRegister } from '../utils/printRegister';
import { exportAtmRecordsToCsv } from '../utils/exportCsv';
import { getAuthHeaders } from '../utils/sessionManager';
import DateInput, { getTodayDate, isValidDateString } from './DateInput';
import ChangePasswordModal from './ChangePasswordModal';

const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
const ACCOUNT_DIGITS_REGEX = /^\d{4,14}$/;

interface AtmRecord {
  _id: string;
  serialId: string;
  receivedDate: string;
  name: string;
  accountNumber: string;
  mobileNumber: string;
  deliveryStatus: 'Pending' | 'Delivered' | 'Blocked';
  isVerified: boolean;
  deliveredDate?: string;
  enteredBy?: string;
  verifiedBy?: string;
  deliveredBy?: string;
}

export default function StaffDashboard({
  currentUser,
  onLogout,
  onSessionExpired,
  onOperation,
  sessionTimers,
}: any) {
  const [atmRecords, setAtmRecords] = useState<AtmRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [commandText, setCommandText] = useState('');
  const [viewMode, setViewMode] = useState<'ALL' | 'PENDING' | 'DELIVERED' | 'BLOCKED'>('ALL');

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [saveNotice, setSaveNotice] = useState('');

  const searchInputRef = useRef<any>(null);
  const nameInputRef = useRef<any>(null);
  const deliveryMobileRef = useRef<any>(null);

  const [isModalVisible, setIsModalVisible] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    accountNumber: '',
    mobileNumber: '',
    receivedDate: getTodayDate(),
  });

  const [deliveringRecord, setDeliveringRecord] = useState<AtmRecord | null>(null);
  const [deliveryMobile, setDeliveryMobile] = useState('');

  const [isPwdModalVisible, setIsPwdModalVisible] = useState(false);

  useEffect(() => {
    fetchRecords();
  }, []);

  const handleUnauthorized = (response: Response, data: any) => {
    if (response.status === 401) {
      onSessionExpired?.(data?.error || 'Session expired. Please sign in again.');
      return true;
    }
    return false;
  };

  const fetchRecords = async () => {
    try {
      const response = await fetch(`${API_URL}/records`, {
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (handleUnauthorized(response, data)) return;
      if (Array.isArray(data)) {
        setAtmRecords(data);
      }
    } catch (error) {
      console.error('Error fetching records:', error);
    }
  };

  const verifiedRecords = atmRecords.filter((r) => r.isVerified);
  const stats = {
    total: verifiedRecords.length,
    pending: verifiedRecords.filter((r) => r.deliveryStatus === 'Pending').length,
    delivered: verifiedRecords.filter((r) => r.deliveryStatus === 'Delivered').length,
    blocked: verifiedRecords.filter((r) => r.deliveryStatus === 'Blocked').length,
  };

  const filteredRecords = verifiedRecords.filter((record) => {
    const matchesSearch =
      record.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      record.accountNumber.includes(searchQuery) ||
      record.serialId.includes(searchQuery);

    const matchesView =
      viewMode === 'ALL' ||
      (viewMode === 'PENDING' && record.deliveryStatus === 'Pending') ||
      (viewMode === 'DELIVERED' && record.deliveryStatus === 'Delivered') ||
      (viewMode === 'BLOCKED' && record.deliveryStatus === 'Blocked');

    const matchesFrom = !fromDate || record.receivedDate >= fromDate;
    const matchesTo = !toDate || record.receivedDate <= toDate;

    return matchesSearch && matchesView && matchesFrom && matchesTo;
  });

  const openDeliverModal = (record: AtmRecord) => {
    onOperation?.();
    setDeliveringRecord(record);
    setDeliveryMobile((record.mobileNumber || '').replace(/\D/g, '').slice(0, 10));
    setTimeout(() => deliveryMobileRef.current?.focus(), 100);
  };

  const confirmDelivery = async () => {
    if (!deliveringRecord) return;

    const cleanedMobile = deliveryMobile.trim();
    if (!INDIAN_MOBILE_REGEX.test(cleanedMobile)) {
      return alert('Invalid Mobile Number! It must be 10 digits and start with 6, 7, 8, or 9.');
    }

    try {
      const response = await fetch(`${API_URL}/records/${deliveringRecord._id}`, {
        method: 'PATCH',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ mobileNumber: cleanedMobile }),
      });

      const data = await response.json();
      if (handleUnauthorized(response, data)) return;
      if (!response.ok) return alert(data.error || 'Could not update delivery status.');

      onOperation?.();
      setDeliveringRecord(null);
      setDeliveryMobile('');
      fetchRecords();
    } catch (error) {
      console.error('Delivery update failed:', error);
      alert('Network error while updating delivery status.');
    }
  };

  const clearDateFilters = () => {
    setFromDate('');
    setToDate('');
  };

  const filterToday = () => {
    const today = getTodayDate();
    setFromDate(today);
    setToDate(today);
    onOperation?.();
  };

  const handlePrint = () => {
    onOperation?.();
    const printableMode = viewMode === 'PENDING' ? 'ALL' : viewMode;
    printAtmRegister(filteredRecords, printableMode, { fromDate, toDate });
  };

  const handleExportCsv = () => {
    onOperation?.();
    exportAtmRecordsToCsv(filteredRecords, viewMode);
  };

  const handleCommandSubmit = () => {
    const cmd = commandText.trim().toUpperCase();
    setCommandText('');
    if (!cmd) return;

    onOperation?.();

    if (cmd === 'ACARD') {
      setSaveNotice('');
      setFormData({
        name: '',
        accountNumber: '',
        mobileNumber: '',
        receivedDate: getTodayDate(),
      });
      setIsModalVisible(true);
      setTimeout(() => nameInputRef.current?.focus(), 100);
    } else if (cmd === 'SCARD') {
      searchInputRef.current?.focus();
    } else if (cmd === 'DCARD') {
      setViewMode('DELIVERED');
    } else if (cmd === 'BCARD') {
      setViewMode('BLOCKED');
    } else if (cmd === 'ALL') {
      setViewMode('ALL');
      clearDateFilters();
    } else if (cmd === 'PCARD') {
      handlePrint();
    } else if (cmd === 'ECARD') {
      handleExportCsv();
    } else if (cmd === 'XCARD' || cmd === 'MCARD' || cmd === 'VCARD' || cmd === 'UCARD') {
      alert(
        'Access Denied: Only Admins can execute Verify, Modify, User Management, or Manual Block commands.'
      );
    } else {
      alert(`Invalid Code: ${cmd}\nAvailable: ACARD, SCARD, DCARD, BCARD, PCARD, ECARD, ALL`);
    }
  };

  const handleSaveEntry = async () => {
    const cleanedName = formData.name.trim();
    const cleanedAccount = formData.accountNumber.trim();
    if (!cleanedName || !cleanedAccount) return alert('Fill Customer Name and Account Digits.');

    if (!ACCOUNT_DIGITS_REGEX.test(cleanedAccount)) {
      return alert('Account number must be 4 digits (last 4 on packet) up to 14 digits.');
    }

    const cleanedMobile = formData.mobileNumber.trim();
    if (cleanedMobile && !INDIAN_MOBILE_REGEX.test(cleanedMobile)) {
      return alert('Invalid Mobile Number! It must be 10 digits and start with 6, 7, 8, or 9.');
    }

    const entryDate = formData.receivedDate.trim() || getTodayDate();
    if (!isValidDateString(entryDate)) {
      return alert('Please enter a valid date in YYYY-MM-DD format.');
    }

    const newEntry = {
      name: cleanedName,
      accountNumber: cleanedAccount,
      mobileNumber: cleanedMobile,
      receivedDate: entryDate,
    };

    try {
      const response = await fetch(`${API_URL}/records`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify(newEntry),
      });

      const savedRecord = await response.json();
      if (handleUnauthorized(response, savedRecord)) return;
      if (!response.ok) return alert(savedRecord.error || 'Could not save entry.');

      onOperation?.();
      setSaveNotice(
        `Saved S/N ${savedRecord.serialId} (${savedRecord.name}) — Visible after Admin verification.`
      );

      setFormData({
        name: '',
        accountNumber: '',
        mobileNumber: '',
        receivedDate: entryDate,
      });
      fetchRecords();
      setTimeout(() => nameInputRef.current?.focus(), 100);
    } catch (error) {
      console.error('Error saving record:', error);
      alert('Network error while saving entry.');
    }
  };

  const hasDateFilter = Boolean(fromDate || toDate);

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* HEADER */}
      <View style={styles.appHeader}>
        <View style={styles.headerLeft}>
          <View style={styles.headerBrandRow}>
            <View style={styles.miniLogo}>
              <Text style={styles.miniLogoText}>C</Text>
            </View>
            <View>
              <Text style={styles.appTitle}>Staff Dashboard</Text>
              <Text style={styles.appSubtitle}>Welcome, {currentUser.name} • Verified Only</Text>
            </View>
          </View>
        </View>

        <View style={styles.headerRight}>
          {sessionTimers && (
            <View
              style={[
                styles.sessionPill,
                sessionTimers.isWarning && styles.sessionPillWarning,
              ]}
            >
              <Text style={styles.sessionPillText}>
                Idle {sessionTimers.idleText} • Sess {sessionTimers.sessionText}
              </Text>
            </View>
          )}
          <View style={styles.commandWrapper}>
            <TextInput
              style={styles.commandInputInline}
              placeholder="Cmd (ACARD)"
              placeholderTextColor="#94a3b8"
              value={commandText}
              onChangeText={setCommandText}
              onSubmitEditing={handleCommandSubmit}
              returnKeyType="go"
              autoCapitalize="characters"
              autoCorrect={false}
            />
            <TouchableOpacity style={styles.commandGoBtn} onPress={handleCommandSubmit}>
              <Text style={styles.commandGoBtnText}>Go</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={styles.pwdBtn}
            onPress={() => {
              onOperation?.();
              setIsPwdModalVisible(true);
            }}
          >
            <Text style={styles.pwdBtnText}>Password</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
            <Text style={styles.logoutBtnText}>Logout</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.container}>
        {/* SUMMARY STAT CARDS */}
        <View style={styles.statsRow}>
          <TouchableOpacity
            style={[styles.statCard, viewMode === 'ALL' && styles.statCardActiveNavy]}
            onPress={() => {
              setViewMode('ALL');
              onOperation?.();
            }}
          >
            <Text style={styles.statValue}>{stats.total}</Text>
            <Text style={styles.statLabel}>Verified Cards</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.statCard, viewMode === 'PENDING' && styles.statCardActiveAmber]}
            onPress={() => {
              setViewMode(viewMode === 'PENDING' ? 'ALL' : 'PENDING');
              onOperation?.();
            }}
          >
            <Text style={[styles.statValue, { color: '#b45309' }]}>{stats.pending}</Text>
            <Text style={styles.statLabel}>Pending Delivery</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.statCard, viewMode === 'DELIVERED' && styles.statCardActiveGreen]}
            onPress={() => {
              setViewMode(viewMode === 'DELIVERED' ? 'ALL' : 'DELIVERED');
              onOperation?.();
            }}
          >
            <Text style={[styles.statValue, { color: '#15803d' }]}>{stats.delivered}</Text>
            <Text style={styles.statLabel}>Delivered</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.statCard, viewMode === 'BLOCKED' && styles.statCardActiveGray]}
            onPress={() => {
              setViewMode(viewMode === 'BLOCKED' ? 'ALL' : 'BLOCKED');
              onOperation?.();
            }}
          >
            <Text style={[styles.statValue, { color: '#475569' }]}>{stats.blocked}</Text>
            <Text style={styles.statLabel}>Blocked</Text>
          </TouchableOpacity>
        </View>

        {/* TOOLBAR: SEARCH + EXPORT CSV + PRINT BUTTON */}
        <View style={styles.toolbar}>
          <TextInput
            ref={searchInputRef}
            style={styles.searchInput}
            placeholder="🔍 Search Verified Records by S/N, Name, or Account Digits..."
            placeholderTextColor="#94a3b8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          <TouchableOpacity style={styles.csvBtn} onPress={handleExportCsv}>
            <Text style={styles.csvBtnText}>⬇ Export CSV</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.printBtn} onPress={handlePrint}>
            <Text style={styles.printBtnText}>🖨️ Print A4 ({filteredRecords.length})</Text>
          </TouchableOpacity>
        </View>

        {/* DATE-WISE FILTER BAR */}
        <View style={styles.dateFilterBar}>
          <View style={styles.dateFilterGroup}>
            <Text style={styles.dateFilterLabel}>From:</Text>
            <DateInput value={fromDate} onChange={setFromDate} compact />
          </View>
          <View style={styles.dateFilterGroup}>
            <Text style={styles.dateFilterLabel}>To:</Text>
            <DateInput value={toDate} onChange={setToDate} compact />
          </View>
          <TouchableOpacity style={styles.todayBtn} onPress={filterToday}>
            <Text style={styles.todayBtnText}>Today</Text>
          </TouchableOpacity>
          {hasDateFilter && (
            <TouchableOpacity style={styles.clearDateBtn} onPress={clearDateFilters}>
              <Text style={styles.clearDateBtnText}>Clear Dates</Text>
            </TouchableOpacity>
          )}
        </View>

        {(viewMode !== 'ALL' || hasDateFilter) && (
          <View
            style={[
              styles.filterAlert,
              viewMode === 'BLOCKED' && styles.filterAlertBlocked,
              viewMode === 'PENDING' && styles.filterAlertPending,
            ]}
          >
            <Text
              style={[
                styles.filterAlertText,
                viewMode === 'BLOCKED' && styles.filterAlertTextBlocked,
                viewMode === 'PENDING' && styles.filterAlertTextPending,
              ]}
            >
              Active Filter:{' '}
              {viewMode === 'PENDING'
                ? 'Pending Delivery Cards'
                : viewMode === 'DELIVERED'
                ? 'Delivered Cards'
                : viewMode === 'BLOCKED'
                ? 'Blocked Cards'
                : 'All Verified Cards'}
              {hasDateFilter
                ? ` | Date: ${fromDate || 'Start'} to ${toDate || 'Latest'}`
                : ''}{' '}
              (Type "ALL" to reset)
            </Text>
          </View>
        )}

        {/* TABLE CONTAINER */}
        <ScrollView horizontal contentContainerStyle={{ flexGrow: 1 }} style={styles.tableWrapper}>
          <View style={styles.tableInner}>
            <View style={styles.tableHeaderRow}>
              <Text style={[styles.headerCell, styles.colSn]}>S/N</Text>
              <Text style={[styles.headerCell, styles.colDate]}>Rcvd Date</Text>
              <Text style={[styles.headerCell, styles.colName]}>Customer Name</Text>
              <Text style={[styles.headerCell, styles.colAcc]}>Account No.</Text>
              <Text style={[styles.headerCell, styles.colMob]}>Mobile No.</Text>
              <Text style={[styles.headerCell, styles.colStatus]}>Status</Text>
              <Text style={[styles.headerCell, styles.colAction]}>Action</Text>
            </View>

            <FlatList
              data={filteredRecords}
              keyExtractor={(item) => item._id}
              ListEmptyComponent={
                <Text style={styles.emptyText}>No verified ATM card records match this view.</Text>
              }
              renderItem={({ item, index }) => (
                <View
                  style={[
                    styles.tableRow,
                    index % 2 === 1 && styles.tableRowAlt,
                    item.deliveryStatus === 'Blocked' && styles.rowBlocked,
                  ]}
                >
                  <Text style={[styles.cellText, styles.colSn, styles.boldText]}>
                    {item.serialId}
                  </Text>
                  <Text style={[styles.cellText, styles.colDate]}>{item.receivedDate}</Text>
                  <Text style={[styles.cellText, styles.colName, styles.nameText]}>
                    {item.name}
                  </Text>
                  <Text style={[styles.cellText, styles.colAcc, styles.monoText]}>
                    {item.accountNumber}
                  </Text>
                  <Text style={[styles.cellText, styles.colMob]}>{item.mobileNumber || 'N/A'}</Text>

                  <View style={styles.colStatus}>
                    <Text
                      style={[
                        styles.statusBadge,
                        item.deliveryStatus === 'Delivered'
                          ? styles.badgeSuccess
                          : item.deliveryStatus === 'Blocked'
                          ? styles.badgeBlocked
                          : styles.badgePending,
                      ]}
                    >
                      {item.deliveryStatus}
                    </Text>
                    {item.deliveryStatus === 'Delivered' && item.deliveredDate ? (
                      <Text style={styles.auditMetaText}>
                        {item.deliveredDate}
                        {item.deliveredBy ? ` (${item.deliveredBy})` : ''}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.colAction}>
                    {item.deliveryStatus === 'Pending' ? (
                      <TouchableOpacity
                        style={styles.deliverButton}
                        onPress={() => openDeliverModal(item)}
                      >
                        <Text style={styles.deliverButtonText}>Deliver</Text>
                      </TouchableOpacity>
                    ) : (
                      <Text style={styles.noActionText}>—</Text>
                    )}
                  </View>
                </View>
              )}
            />
          </View>
        </ScrollView>
      </View>

      {/* DELIVERY CONFIRMATION MODAL */}
      <Modal visible={deliveringRecord !== null} animationType="fade" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Confirm ATM Card Delivery</Text>
            {deliveringRecord && (
              <View style={styles.deliveryInfoBox}>
                <Text style={styles.deliveryInfoText}>
                  <Text style={styles.boldText}>S/N:</Text> {deliveringRecord.serialId}
                </Text>
                <Text style={styles.deliveryInfoText}>
                  <Text style={styles.boldText}>Customer:</Text> {deliveringRecord.name}
                </Text>
                <Text style={styles.deliveryInfoText}>
                  <Text style={styles.boldText}>Account No:</Text> {deliveringRecord.accountNumber}
                </Text>
              </View>
            )}
            <Text style={styles.inputLabel}>
              Receiver / Customer Mobile Number (Starts with 6, 7, 8, or 9)
            </Text>
            <TextInput
              ref={deliveryMobileRef}
              style={styles.input}
              keyboardType="numeric"
              maxLength={10}
              placeholder="Enter 10-digit mobile number"
              value={deliveryMobile}
              onChangeText={(t) => setDeliveryMobile(t.replace(/\D/g, ''))}
              onSubmitEditing={confirmDelivery}
            />
            {deliveryMobile.length > 0 && !/^[6-9]/.test(deliveryMobile) && (
              <Text style={styles.errorText}>Mobile number must start with 6, 7, 8, or 9.</Text>
            )}
            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => {
                  setDeliveringRecord(null);
                  setDeliveryMobile('');
                }}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmDeliverBtn} onPress={confirmDelivery}>
                <Text style={styles.saveButtonText}>Confirm Delivery</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ADD MODAL */}
      <Modal visible={isModalVisible} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>ACARD - Add New ATM Card</Text>

            {saveNotice !== '' && (
              <View style={styles.saveNoticeBox}>
                <Text style={styles.saveNoticeText}>✓ {saveNotice}</Text>
              </View>
            )}

            <ScrollView>
              <Text style={styles.inputLabel}>
                Received Date (Defaults to today — change if entering older batch)
              </Text>
              <DateInput
                value={formData.receivedDate}
                onChange={(date) => setFormData({ ...formData, receivedDate: date })}
              />

              <Text style={styles.inputLabel}>Customer Name</Text>
              <TextInput
                ref={nameInputRef}
                style={styles.input}
                placeholder="Enter customer name on packet"
                placeholderTextColor="#94a3b8"
                value={formData.name}
                onChangeText={(t) => setFormData({ ...formData, name: t })}
              />

              <Text style={styles.inputLabel}>
                Account No. (Last 4 Digits on Packet or Full 14-Digit A/C)
              </Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                maxLength={14}
                placeholder="e.g. 4821 (last 4) or 14-digit A/C"
                placeholderTextColor="#94a3b8"
                value={formData.accountNumber}
                onChangeText={(t) =>
                  setFormData({ ...formData, accountNumber: t.replace(/\D/g, '') })
                }
              />
              {formData.accountNumber.length > 0 && formData.accountNumber.length < 4 && (
                <Text style={styles.errorText}>Enter at least the last 4 digits.</Text>
              )}

              <Text style={styles.inputLabel}>Mobile Number (Optional, starts with 6–9)</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                maxLength={10}
                placeholder="10-digit mobile number"
                placeholderTextColor="#94a3b8"
                value={formData.mobileNumber}
                onChangeText={(t) =>
                  setFormData({ ...formData, mobileNumber: t.replace(/\D/g, '') })
                }
              />
              {formData.mobileNumber.length > 0 && !/^[6-9]/.test(formData.mobileNumber) && (
                <Text style={styles.errorText}>Mobile number must start with 6, 7, 8, or 9.</Text>
              )}
            </ScrollView>
            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => {
                  setSaveNotice('');
                  setIsModalVisible(false);
                }}
              >
                <Text style={styles.cancelButtonText}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveButton} onPress={handleSaveEntry}>
                <Text style={styles.saveButtonText}>Save & Next</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* CHANGE PASSWORD MODAL */}
      <ChangePasswordModal
        visible={isPwdModalVisible}
        onClose={() => setIsPwdModalVisible(false)}
        onOperation={onOperation}
        onSessionExpired={onSessionExpired}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#eef2f7' },
  appHeader: {
    backgroundColor: '#f16623',
    paddingVertical: 12,
    paddingHorizontal: 18,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 3,
    borderBottomColor: '#002060',
  },
  headerLeft: { flexShrink: 1 },
  headerBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  miniLogo: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#002060',
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniLogoText: { color: '#ffffff', fontSize: 18, fontWeight: '900' },
  appTitle: { color: '#ffffff', fontSize: 17, fontWeight: 'bold' },
  appSubtitle: { color: '#fff3eb', fontSize: 12, marginTop: 1 },
  headerRight: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  sessionPill: {
    backgroundColor: 'rgba(0, 32, 96, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 20,
  },
  sessionPillWarning: { backgroundColor: '#dc3545', borderColor: '#ffffff' },
  sessionPillText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
  commandWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 8,
    overflow: 'hidden',
  },
  commandInputInline: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    fontWeight: 'bold',
    color: '#f16623',
    width: 120,
  },
  commandGoBtn: {
    backgroundColor: '#002060',
    paddingVertical: 8,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  commandGoBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  pwdBtn: {
    backgroundColor: '#334155',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  pwdBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
  logoutBtn: {
    backgroundColor: '#002060',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  logoutBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },

  container: {
    flex: 1,
    alignSelf: 'center',
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 1240 : '100%',
    padding: 14,
  },

  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  statCard: {
    flex: 1,
    minWidth: 130,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#dce3ee',
    shadowColor: '#002060',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  statCardActiveNavy: { borderColor: '#002060', borderWidth: 2 },
  statCardActiveAmber: { borderColor: '#b45309', borderWidth: 2 },
  statCardActiveGreen: { borderColor: '#15803d', borderWidth: 2 },
  statCardActiveGray: { borderColor: '#475569', borderWidth: 2 },
  statValue: { fontSize: 20, fontWeight: 'bold', color: '#002060' },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 2,
    textTransform: 'uppercase',
  },

  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 10 },
  searchInput: {
    flex: 1,
    minWidth: 220,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
  },
  csvBtn: {
    backgroundColor: '#198754',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  csvBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
  printBtn: {
    backgroundColor: '#002060',
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  printBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },

  dateFilterBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ffffff',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#dce3ee',
    marginBottom: 10,
  },
  dateFilterGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dateFilterLabel: { fontSize: 13, fontWeight: 'bold', color: '#002060' },
  todayBtn: {
    backgroundColor: '#e6f0ff',
    borderWidth: 1,
    borderColor: '#002060',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  todayBtnText: { color: '#002060', fontWeight: 'bold', fontSize: 12 },
  clearDateBtn: {
    backgroundColor: '#fdecea',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  clearDateBtnText: { color: '#842029', fontWeight: 'bold', fontSize: 12 },

  filterAlert: {
    backgroundColor: '#d4edda',
    padding: 8,
    borderRadius: 8,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#c3e6cb',
  },
  filterAlertText: { color: '#155724', fontSize: 12, fontWeight: 'bold', textAlign: 'center' },
  filterAlertBlocked: { backgroundColor: '#fdecea', borderColor: '#f5c6cb' },
  filterAlertTextBlocked: { color: '#842029' },
  filterAlertPending: { backgroundColor: '#fff3cd', borderColor: '#ffe69c' },
  filterAlertTextPending: { color: '#856404' },

  tableWrapper: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#dce3ee',
    shadowColor: '#002060',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  tableInner: { flex: 1, minWidth: 890, width: '100%' },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#002060',
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  headerCell: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 12,
    paddingHorizontal: 6,
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#edf1f7',
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  tableRowAlt: { backgroundColor: '#f8fafd' },
  rowBlocked: { opacity: 0.72, backgroundColor: '#f3f4f6' },
  cellText: { fontSize: 13, color: '#334155', paddingHorizontal: 6 },
  auditMetaText: { fontSize: 10, color: '#64748b', marginTop: 2 },
  boldText: { fontWeight: 'bold', color: '#0f172a' },
  nameText: { fontWeight: 'bold', color: '#002060' },
  monoText: { fontFamily: Platform.OS === 'web' ? 'monospace' : undefined, fontWeight: '600' },
  emptyText: { textAlign: 'center', padding: 36, color: '#64748b', fontSize: 14 },
  noActionText: { color: '#94a3b8', paddingLeft: 12 },

  colSn: { width: 65 },
  colDate: { width: 105 },
  colName: { flex: 1.5, minWidth: 160 },
  colAcc: { width: 150 },
  colMob: { width: 112 },
  colStatus: { width: 145, paddingHorizontal: 6 },
  colAction: { width: 115, paddingHorizontal: 6 },

  statusBadge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 20,
    fontSize: 11,
    fontWeight: 'bold',
    textAlign: 'center',
    overflow: 'hidden',
    alignSelf: 'flex-start',
  },
  badgePending: { backgroundColor: '#fff3cd', color: '#856404' },
  badgeSuccess: { backgroundColor: '#d4edda', color: '#155724' },
  badgeBlocked: { backgroundColor: '#e2e8f0', color: '#475569', textDecorationLine: 'line-through' },

  deliverButton: {
    backgroundColor: '#002060',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  deliverButtonText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalContent: {
    backgroundColor: '#fff',
    width: '100%',
    maxWidth: 480,
    borderRadius: 14,
    padding: 22,
    maxHeight: '85%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 8,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#002060',
    marginBottom: 15,
    textAlign: 'center',
  },
  deliveryInfoBox: {
    backgroundColor: '#f4f7fb',
    borderWidth: 1,
    borderColor: '#d9e2ef',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    gap: 4,
  },
  deliveryInfoText: { fontSize: 14, color: '#1e293b' },
  saveNoticeBox: {
    backgroundColor: '#d4edda',
    borderColor: '#c3e6cb',
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  saveNoticeText: { color: '#155724', fontSize: 12, fontWeight: 'bold', textAlign: 'center' },
  inputLabel: { fontSize: 13, fontWeight: 'bold', color: '#334155', marginBottom: 5, marginTop: 10 },
  input: {
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: '#f8fafc',
    color: '#0f172a',
  },
  errorText: { color: '#dc3545', fontSize: 12, fontWeight: 'bold', marginTop: 5 },
  modalActionRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 22 },
  cancelButton: {
    flex: 1,
    backgroundColor: '#e2e8f0',
    padding: 12,
    borderRadius: 8,
    marginRight: 10,
    alignItems: 'center',
  },
  cancelButtonText: { color: '#334155', fontWeight: 'bold', fontSize: 15 },
  saveButton: {
    flex: 1,
    backgroundColor: '#f16623',
    padding: 12,
    borderRadius: 8,
    marginLeft: 10,
    alignItems: 'center',
  },
  confirmDeliverBtn: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    marginLeft: 10,
    alignItems: 'center',
    backgroundColor: '#198754',
  },
  saveButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
});
