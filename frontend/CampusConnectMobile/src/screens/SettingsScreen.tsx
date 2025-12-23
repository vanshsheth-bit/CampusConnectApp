import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Modal, TextInput, ActivityIndicator, Switch, DeviceEventEmitter } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Ionicons, MaterialIcons, Feather } from '@expo/vector-icons';
import CollegeYearFilter from '../components/CollegeYearFilter';
import DropDownPicker from 'react-native-dropdown-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../utils/api';
import { removeFcmTokenFromBackend } from '../utils/fcm-api';
import { useTheme } from '../context/ThemeContext';
import * as Clipboard from 'expo-clipboard';
import { Share } from 'react-native';
import { Linking } from 'react-native';

// Legal docs are now rendered in-app via LegalDocScreen

type SectionProps = {
  title: string;
  children: React.ReactNode;
};

const Section: React.FC<SectionProps> = ({ title, children }) => {
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;
  return (
    <View style={themedStyles.section}>
      <Text style={themedStyles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
};

const SettingsScreen = ({ navigation }: { navigation: any }) => {
  const [showChangePw, setShowChangePw] = useState(false);
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [changing, setChanging] = useState(false);
  const [userGender, setUserGender] = useState<'M'|'F'|'O'|null>(null);
  const [personalIntent, setPersonalIntent] = useState<'DATING' | 'FRIEND' | 'STUDY' | 'ALL' | null>(null);

  // Theme and language state
  const { theme, toggleTheme, setTheme } = useTheme();
  console.log('SettingsScreen render, theme:', theme);
  // Filter Preferences state
  const [showFilter, setShowFilter] = useState(false);
  const [filterGender, setFilterGender] = useState<'M' | 'F' | 'O' | 'ALL'>('ALL');
  const [filterIntent, setFilterIntent] = useState<'DATING' | 'FRIEND' | 'STUDY' | 'ALL'>('ALL');
  // Temporary state for modal
  const [tempFilterGender, setTempFilterGender] = useState<'M' | 'F' | 'O' | 'ALL'>('ALL');
  const [tempFilterIntent, setTempFilterIntent] = useState<'DATING' | 'FRIEND' | 'STUDY' | 'ALL'>('ALL');
  // College/year filter state
  const [filterCollegeId, setFilterCollegeId] = useState<number|null>(null);
  const [filterYear, setFilterYear] = useState<string|null>(null);
  const [tempFilterCollegeId, setTempFilterCollegeId] = useState<number|null>(null);
  const [tempFilterYear, setTempFilterYear] = useState<string|null>(null);
  const [personalCollegeId, setPersonalCollegeId] = useState<number|null>(null);
  const [personalYear, setPersonalYear] = useState<string|null>(null);

  const [showReferralModal, setShowReferralModal] = useState(false);
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [referredUsers, setReferredUsers] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      // Fetch user gender for default filter
      try {
        const token = await AsyncStorage.getItem('@auth_token');
        if (token) {
          const res = await api.get('/users/profile/');
          if (res.data && res.data.gender) {
            setUserGender(res.data.gender);
          }
          if (res.data && res.data.intent) {
            setPersonalIntent(res.data.intent);
          }
          if (res.data && res.data.college && res.data.college.id) {
            setPersonalCollegeId(res.data.college.id);
            setFilterCollegeId(res.data.college.id);
            setTempFilterCollegeId(res.data.college.id);
          }
          if (res.data && res.data.year) {
            setPersonalYear(res.data.year);
            setFilterYear(res.data.year);
            setTempFilterYear(null); // default to all years
          }
        }
      } catch {}
      const storedTheme = await AsyncStorage.getItem('app_theme');
      if (storedTheme === 'dark' || storedTheme === 'light') {
        // Optionally: set initial theme here if needed
      }
      const storedGender = await AsyncStorage.getItem('filter_gender');
      const storedIntent = await AsyncStorage.getItem('filter_intent');
      const storedCollegeId = await AsyncStorage.getItem('filter_college_id');
      const storedYear = await AsyncStorage.getItem('filter_year');
      const token = await AsyncStorage.getItem('@auth_token');
      try {
        if (token) {
          const res = await api.get('/users/profile/');
          // Gender
          if (!storedGender) {
            if (res.data && res.data.gender === 'M') setFilterGender('F');
            else if (res.data && res.data.gender === 'F') setFilterGender('M');
            else setFilterGender('ALL');
          } else {
            setFilterGender(storedGender as any);
          }
          // Intent
          if (!storedIntent && res.data && res.data.intent) {
            setFilterIntent(res.data.intent);
          } else if (storedIntent) {
            setFilterIntent(storedIntent as any);
          }
          // College
          if (!storedCollegeId && res.data && res.data.college && res.data.college.id) {
            setFilterCollegeId(res.data.college.id);
            setTempFilterCollegeId(res.data.college.id);
          } else if (storedCollegeId) {
            setFilterCollegeId(Number(storedCollegeId));
            setTempFilterCollegeId(Number(storedCollegeId));
          }
          // Year
          if (!storedYear) {
            setFilterYear('all');
            setTempFilterYear('all');
          } else {
            setFilterYear(storedYear);
            setTempFilterYear(storedYear);
          }
        }

        // Fetch referral info
        try {
          const dashboardRes = await api.get('/users/dashboard/');
          setReferralCode(dashboardRes.data.referral_code ?? null);
          setReferredUsers(dashboardRes.data.referred_users ?? []);
        } catch {}
      } catch {}
    })();
  }, [userGender]);

  const handleLogout = async () => {
    try {
      await removeFcmTokenFromBackend();
    } catch (err) {
      // Safe fallback: proceed even if FCM removal fails
      console.warn('[Logout] FCM token removal failed:', err);
    }
    try {
      const refresh = await AsyncStorage.getItem('@jwt_refresh');
      if (refresh) {
        await api.post('/users/logout/', { refresh });
      } else {
        // Legacy logout (no refresh token available)
        await api.post('/users/logout/');
      }
    } catch (e) {
      console.warn('[Logout] backend logout failed, proceeding to local cleanup', e);
    }
    await AsyncStorage.removeItem('@jwt_access');
    await AsyncStorage.removeItem('@jwt_refresh');
    await AsyncStorage.removeItem('@auth_token');
    await AsyncStorage.removeItem('user_id');
    await AsyncStorage.removeItem('filter_gender');
    await AsyncStorage.removeItem('filter_intent');
    await AsyncStorage.removeItem('filter_college_id');
    await AsyncStorage.removeItem('filter_year');
    navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
  };

  const [deleting, setDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [otp, setOtp] = useState('');
  const [requestingOtp, setRequestingOtp] = useState(false);
  const handleRequestDeleteOtp = async () => {
    if (requestingOtp) return;
    setRequestingOtp(true);
    try {
      await api.post('/users/request-delete-account-otp/');
      Alert.alert('OTP Sent', 'We have emailed a 6-digit OTP to your registered email.');
    } catch (e: any) {
      const msg = e?.response?.data?.error || 'Failed to request OTP. Please try again.';
      Alert.alert('Error', msg);
    } finally {
      setRequestingOtp(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!otp || otp.length < 4) {
      Alert.alert('Missing OTP', 'Please enter the OTP sent to your email.');
      return;
    }
    if (deleting) return;
    setDeleting(true);
    try {
      await removeFcmTokenFromBackend();
      await api.delete('/users/delete-account/', { data: { otp } });
      await AsyncStorage.removeItem('@jwt_access');
      await AsyncStorage.removeItem('@jwt_refresh');
      await AsyncStorage.removeItem('@auth_token');
      await AsyncStorage.removeItem('user_id');
      setShowDeleteModal(false);
      Alert.alert('Account Deleted', 'Your account has been deleted.');
      navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Failed to delete account. Please check your OTP and try again.';
      Alert.alert('Error', msg);
    } finally {
      setDeleting(false);
    }
  };

  const handleChangePassword = async () => {
    if (!oldPw || !newPw) {
      Alert.alert('Error', 'Please enter both old and new passwords.');
      return;
    }
    setChanging(true);
    try {
      await api.post('/users/change-password/', { old_password: oldPw, new_password: newPw });
      Alert.alert('Success', 'Password changed successfully.');
      setShowChangePw(false);
      setOldPw('');
      setNewPw('');
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.error || 'Failed to change password.');
    } finally {
      setChanging(false);
    }
  };

  const saveFilterPrefs = async () => {
    await AsyncStorage.setItem('filter_gender', tempFilterGender);
    await AsyncStorage.setItem('filter_intent', tempFilterIntent);
    if (tempFilterCollegeId) {
      await AsyncStorage.setItem('filter_college_id', tempFilterCollegeId.toString());
      setFilterCollegeId(tempFilterCollegeId);
    } else {
      await AsyncStorage.removeItem('filter_college_id');
      setFilterCollegeId(null);
    }
    if (tempFilterYear && tempFilterYear !== 'all') {
      await AsyncStorage.setItem('filter_year', tempFilterYear);
      setFilterYear(tempFilterYear);
    } else {
      await AsyncStorage.removeItem('filter_year');
      setFilterYear(null);
    }
    setFilterGender(tempFilterGender);
    setFilterIntent(tempFilterIntent);
    setShowFilter(false);
    DeviceEventEmitter.emit('refreshSwipeFilters');
    Alert.alert('Saved', 'Filter preferences updated.');
  };

  const resetFilterPrefs = () => {
    // Default gender: opposite for M/F, otherwise ALL
    let defaultGender: 'M' | 'F' | 'O' | 'ALL' = 'ALL';
    if (userGender === 'M') defaultGender = 'F';
    else if (userGender === 'F') defaultGender = 'M';

    const defaultIntent: 'DATING' | 'FRIEND' | 'STUDY' | 'ALL' =
      (personalIntent as any) || 'ALL';

    setTempFilterGender(defaultGender);
    setTempFilterIntent(defaultIntent);
    setTempFilterCollegeId(personalCollegeId ?? null);
    // "All years" is represented by 'all' in the dropdown / null in storage
    setTempFilterYear('all');
  };

  // When opening modal, sync temp state
  useEffect(() => {
    if (showFilter) {
      setTempFilterGender(filterGender);
      setTempFilterIntent(filterIntent);
      setTempFilterCollegeId(filterCollegeId);
      setTempFilterYear(filterYear);
    }
  }, [showFilter]);

  // Theme-based styles
  const themedStyles = theme === 'dark' ? stylesDark : styles;

  // Dropdown states for filter modal
  const [collegeDropdownOpen, setCollegeDropdownOpen] = useState(false);
  const [collegeDropdownItems, setCollegeDropdownItems] = useState<{ label: string, value: number }[]>([]);
  const [yearDropdownOpen, setYearDropdownOpen] = useState(false);
  const [yearDropdownItems, setYearDropdownItems] = useState<{ label: string, value: string }[]>([
    { label: 'All Years', value: 'all' },
    { label: '1st', value: '1st' },
    { label: '2nd', value: '2nd' },
    { label: '3rd', value: '3rd' },
    { label: '4th', value: '4th' },
    { label: '5th', value: '5th' },
  ]);

  // Fetch colleges for dropdown when modal opens
  useEffect(() => {
    if (showFilter) {
      setCollegeDropdownOpen(false);
      setYearDropdownOpen(false);
      setCollegeDropdownItems([]);
      api.get('/users/colleges/').then(res => {
        if (Array.isArray(res.data)) {
          const items = res.data.map((c: any) => ({ label: c.name, value: c.id }));
          setCollegeDropdownItems(items);
        }
      });
    }
  }, [showFilter]);

  return (
    <ScrollView style={themedStyles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      {/* Account */}
      <Section title="Account">
        <TouchableOpacity style={themedStyles.row} onPress={() => navigation.navigate('Profile')}>
          <Ionicons name="person-circle-outline" size={22} color="#4f46e5" style={themedStyles.icon} />
          <Text style={themedStyles.rowText}>Edit Profile</Text>
        </TouchableOpacity>
        <TouchableOpacity style={themedStyles.row} onPress={() => setShowChangePw(true)}>
          <Feather name="lock" size={20} color="#4f46e5" style={themedStyles.icon} />
          <Text style={themedStyles.rowText}>Change Password</Text>
        </TouchableOpacity>
      </Section>
      {/* Change Password Modal */}
      <Modal visible={showChangePw} animationType="slide" transparent>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center' }}>
          <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 24, width: '85%' }}>
            <Text style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 16 }}>Change Password</Text>
            <TextInput
              placeholder="Old Password"
              value={oldPw}
              onChangeText={setOldPw}
              secureTextEntry
              style={themedStyles.input}
            />
            <TextInput
              placeholder="New Password"
              value={newPw}
              onChangeText={setNewPw}
              secureTextEntry
              style={themedStyles.input}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 16 }}>
              <TouchableOpacity onPress={() => setShowChangePw(false)} style={{ marginRight: 16 }}>
                <Text style={{ color: '#ef4444', fontWeight: 'bold' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleChangePassword} disabled={changing}>
                {changing ? <ActivityIndicator color="#4f46e5" /> : <Text style={{ color: '#4f46e5', fontWeight: 'bold' }}>Change</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Privacy & Security */}
      <Section title="Privacy & Security">
        <TouchableOpacity style={themedStyles.row} onPress={() => navigation.navigate('BlockedUsers')}>
          <Feather name="user-x" size={20} color="#4f46e5" style={themedStyles.icon} />
          <Text style={themedStyles.rowText}>Blocked Users</Text>
        </TouchableOpacity>
      </Section>



      {/* App Preferences */}
      <Section title="App Preferences">
        <TouchableOpacity
          style={themedStyles.row}
          onPress={toggleTheme}
        >
          <Feather name="moon" size={20} color="#4f46e5" style={themedStyles.icon} />
          <Text style={themedStyles.rowText}>Theme: {theme === 'dark' ? 'Dark' : 'Light'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={themedStyles.row} onPress={() => setShowFilter(true)}>
          <Feather name="filter" size={20} color="#4f46e5" style={themedStyles.icon} />
          <Text style={themedStyles.rowText}>Filter Preferences: {filterGender}, {filterIntent}</Text>
        </TouchableOpacity>
      </Section>
      {/* Filter Preferences Modal */}
      <Modal visible={showFilter} animationType="slide" transparent>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center' }}>
          <View style={{ backgroundColor: theme === 'dark' ? '#18181b' : '#fff', borderRadius: 16, padding: 24, width: '85%' }}>
            <Text style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 16, color: theme === 'dark' ? '#f3f4f6' : '#1a1a2e' }}>Filter Preferences</Text>
            <Text style={{ fontWeight: '600', marginBottom: 8, color: theme === 'dark' ? '#f3f4f6' : '#1a1a2e' }}>Gender</Text>
            <View style={{ flexDirection: 'row', marginBottom: 12 }}>
              {['ALL', 'M', 'F', 'O'].map((g) => {
                const isActive = tempFilterGender === g;
                return (
                  <TouchableOpacity
                    key={g}
                    onPress={() => {
                      setTempFilterGender(g as any);
                    }}
                    style={{
                      backgroundColor: isActive ? (theme === 'dark' ? '#4f46e5' : '#e0e7ff') : 'transparent',
                      borderRadius: 16,
                      paddingVertical: 8,
                      paddingHorizontal: 16,
                      marginRight: 8,
                      borderWidth: isActive ? 0 : 1,
                      borderColor: theme === 'dark' ? '#444' : '#e5e7eb',
                      flexDirection: 'row',
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ color: isActive ? (theme === 'dark' ? '#fff' : '#3730a3') : (theme === 'dark' ? '#f3f4f6' : '#1a1a2e'), fontWeight: isActive ? 'bold' : 'normal' }}>
                      {g === 'ALL' ? 'All' : g === 'M' ? 'Male' : g === 'F' ? 'Female' : 'Other'}
                    </Text>
                    {isActive && <Feather name="check" size={16} color={theme === 'dark' ? '#fff' : '#3730a3'} style={{ marginLeft: 4 }} />}
                  </TouchableOpacity>
                );
              })}
            </View>
            {/* College Dropdown Filter */}
            <Text style={{ fontWeight: '600', marginBottom: 8, color: theme === 'dark' ? '#f3f4f6' : '#1a1a2e' }}>College</Text>
            <DropDownPicker
              open={collegeDropdownOpen}
              value={tempFilterCollegeId}
              items={collegeDropdownItems}
              setOpen={setCollegeDropdownOpen}
              setValue={setTempFilterCollegeId}
              setItems={setCollegeDropdownItems}
              placeholder="Select College"
              style={[themedStyles.dropdown, { marginBottom: 12 }]}
              dropDownContainerStyle={themedStyles.dropdownContainer}
              listMode="MODAL"
              searchable
              searchPlaceholder="Search college..."
              zIndex={3000}
            />
            <TouchableOpacity
              onPress={() => setTempFilterCollegeId(null)}
              style={{
                alignSelf: 'flex-start',
                marginBottom: 8,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: theme === 'dark' ? '#444' : '#e5e7eb',
                backgroundColor:
                  tempFilterCollegeId === null
                    ? (theme === 'dark' ? '#4f46e5' : '#e0e7ff')
                    : 'transparent',
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <Text
                style={{
                  color:
                    tempFilterCollegeId === null
                      ? (theme === 'dark' ? '#fff' : '#3730a3')
                      : (theme === 'dark' ? '#f3f4f6' : '#1a1a2e'),
                  fontWeight: tempFilterCollegeId === null ? 'bold' : 'normal',
                }}
              >
                All Colleges
              </Text>
              {tempFilterCollegeId === null && (
                <Feather
                  name="check"
                  size={16}
                  color={theme === 'dark' ? '#fff' : '#3730a3'}
                  style={{ marginLeft: 4 }}
                />
              )}
            </TouchableOpacity>
            {/* Year Dropdown Filter */}
            <Text style={{ fontWeight: '600', marginBottom: 8, marginTop: 12, color: theme === 'dark' ? '#f3f4f6' : '#1a1a2e' }}>Year</Text>
            <DropDownPicker
              open={yearDropdownOpen}
              value={tempFilterYear}
              items={yearDropdownItems}
              setOpen={setYearDropdownOpen}
              setValue={setTempFilterYear}
              setItems={setYearDropdownItems}
              placeholder="Select Year"
              style={[themedStyles.dropdown, { marginBottom: 12 }]}
              dropDownContainerStyle={themedStyles.dropdownContainer}
              listMode="SCROLLVIEW"
              zIndex={2000}
            />
            <Text style={{ fontWeight: '600', marginBottom: 8, marginTop: 12, color: theme === 'dark' ? '#f3f4f6' : '#1a1a2e' }}>Intent</Text>
            <View style={{ flexDirection: 'row', marginBottom: 12 }}>
              {['ALL', 'DATING', 'FRIEND', 'STUDY'].map((i) => {
                const isActive = tempFilterIntent === i;
                return (
                  <TouchableOpacity
                    key={i}
                    onPress={() => {
                      setTempFilterIntent(i as any);
                    }}
                    style={{
                      backgroundColor: isActive ? (theme === 'dark' ? '#4f46e5' : '#e0e7ff') : 'transparent',
                      borderRadius: 16,
                      paddingVertical: 8,
                      paddingHorizontal: 16,
                      marginRight: 8,
                      borderWidth: isActive ? 0 : 1,
                      borderColor: theme === 'dark' ? '#444' : '#e5e7eb',
                      flexDirection: 'row',
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ color: isActive ? (theme === 'dark' ? '#fff' : '#3730a3') : (theme === 'dark' ? '#f3f4f6' : '#1a1a2e'), fontWeight: isActive ? 'bold' : 'normal' }}>
                      {i === 'ALL' ? 'All' : i.charAt(0) + i.slice(1).toLowerCase()}
                    </Text>
                    {isActive && <Feather name="check" size={16} color={theme === 'dark' ? '#fff' : '#3730a3'} style={{ marginLeft: 4 }} />}
                  </TouchableOpacity>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 }}>
              <TouchableOpacity onPress={resetFilterPrefs} style={{}}>
                <Text style={{ color: theme === 'dark' ? '#e5e7eb' : '#6b7280', fontWeight: 'bold' }}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setShowFilter(false)} style={{ marginRight: 16 }}>
                <Text style={{ color: '#ef4444', fontWeight: 'bold' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => saveFilterPrefs()}>
                <Text style={{ color: '#4f46e5', fontWeight: 'bold' }}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Referral Program */}
      <Section title="Referral Program">
        <TouchableOpacity style={themedStyles.row} onPress={() => setShowReferralModal(true)}>
          <Feather name="gift" size={20} color="#4f46e5" style={themedStyles.icon} />
          <Text style={themedStyles.rowText}>Show Referral Code</Text>
        </TouchableOpacity>
        <TouchableOpacity style={themedStyles.row} onPress={() => navigation.navigate('ReferredUsers', { referredUsers })}>
          <Feather name="users" size={20} color="#4f46e5" style={themedStyles.icon} />
          <Text style={themedStyles.rowText}>You Referred...</Text>
        </TouchableOpacity>
      </Section>
      {/* Referral Code Modal */}
      <Modal visible={showReferralModal} animationType="slide" transparent>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center' }}>
          <View style={{ backgroundColor: theme === 'dark' ? '#18181b' : '#fff', borderRadius: 16, padding: 24, width: '85%' }}>
            <Text style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 16, color: theme === 'dark' ? '#f3f4f6' : '#1a1a2e' }}>Your Referral Code</Text>
            {referralCode ? (
              <View style={{ alignItems: 'center', marginBottom: 16 }}>
                <Text style={{ fontSize: 22, fontWeight: 'bold', color: theme === 'dark' ? '#a5b4fc' : '#4f46e5', letterSpacing: 2 }}>{referralCode}</Text>
                <View style={{ flexDirection: 'row', marginTop: 12 }}>
                  <TouchableOpacity onPress={() => { Clipboard.setString(referralCode); }} style={{ marginRight: 24 }}>
                    <Text style={{ color: theme === 'dark' ? '#a5b4fc' : '#3B82F6', fontWeight: 'bold' }}>Copy</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => { Share.share({ message: `Join me on Flingle! Download the app here: https://play.google.com/store/apps/details?id=com.campusconnect.flingle\n\nUse my referral code during signup: ${referralCode}` }); }}>
                    <Text style={{ color: theme === 'dark' ? '#10B981' : '#10B981', fontWeight: 'bold' }}>Share</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <Text style={{ color: theme === 'dark' ? '#a1a1aa' : '#6b7280' }}>No referral code found.</Text>
            )}
            <TouchableOpacity onPress={() => setShowReferralModal(false)} style={{ alignSelf: 'flex-end', marginTop: 8 }}>
              <Text style={{ color: '#ef4444', fontWeight: 'bold' }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* History */}
      <Section title="History">
        <TouchableOpacity style={themedStyles.row} onPress={() => navigation.navigate('PaymentHistory')}>
          <Feather name="credit-card" size={20} color="#4f46e5" style={themedStyles.icon} />
          <Text style={themedStyles.rowText}>Payment History</Text>
        </TouchableOpacity>
        <TouchableOpacity style={themedStyles.row} onPress={() => navigation.navigate('XpHistory')}>
          <Feather name="activity" size={20} color="#4f46e5" style={themedStyles.icon} />
          <Text style={themedStyles.rowText}>XP History</Text>
        </TouchableOpacity>
      </Section>

      {/* Support */}
      <Section title="Support">
        <TouchableOpacity style={themedStyles.row} onPress={() => navigation.navigate('Faq')}>
          <Feather name="help-circle" size={20} color="#4f46e5" style={themedStyles.icon} />
          <Text style={themedStyles.rowText}>Help Center / FAQ</Text>
        </TouchableOpacity>
        <TouchableOpacity style={themedStyles.row} onPress={() => {
          const email = 'campusconnect200528@gmail.com';
          const subject = encodeURIComponent('Flingle App Support');
          const body = encodeURIComponent('Please describe your issue or question below.\n\n');
          const mailto = `mailto:${email}?subject=${subject}&body=${body}`;
          Linking.openURL(mailto);
        }}>
          <Feather name="message-square" size={20} color="#4f46e5" style={themedStyles.icon} />
          <Text style={themedStyles.rowText}>Contact Support</Text>
        </TouchableOpacity>
      </Section>

      {/* Legal */}
      <Section title="Legal">
        <TouchableOpacity
          style={themedStyles.row}
          onPress={async () => {
            try {
              Alert.alert('Exporting...', 'Preparing your data export. Please wait.');
              const response = await api.get('/users/export-data/');
              if (response.status !== 200) {
                Alert.alert('Error', 'Failed to export data. Please try again.');
                return;
              }
              const data = response.data;
              const jsonStr = JSON.stringify(data, null, 2);
              const fileUri = FileSystem.cacheDirectory + `Flingle-gdpr-export-${Date.now()}.json`;
              await FileSystem.writeAsStringAsync(fileUri, jsonStr, { encoding: FileSystem.EncodingType.UTF8 });
              if (!(await Sharing.isAvailableAsync())) {
                Alert.alert('Export Successful', 'Your data was saved as a file, but sharing is not available on this device.');
                return;
              }
              await Sharing.shareAsync(fileUri, {
                mimeType: 'application/json',
                dialogTitle: 'Share or Save Your Data Export',
              });
            } catch (e) {
              Alert.alert('Error', 'An error occurred while exporting your data.');
            }
          }}
        >
          <Feather name="download" size={20} color="#4f46e5" style={themedStyles.icon} />
          <Text style={themedStyles.rowText}>Download My Data</Text>
        </TouchableOpacity>
        <TouchableOpacity style={themedStyles.row} onPress={() => navigation.navigate('LegalDoc', { documentType: 'terms' })}>
          <Feather name="file-text" size={20} color="#4f46e5" style={themedStyles.icon} />
          <Text style={themedStyles.rowText}>Terms of Service</Text>
        </TouchableOpacity>
        <TouchableOpacity style={themedStyles.row} onPress={() => navigation.navigate('LegalDoc', { documentType: 'privacy' })}>
          <Feather name="shield" size={20} color="#4f46e5" style={themedStyles.icon} />
          <Text style={themedStyles.rowText}>Privacy Policy</Text>
        </TouchableOpacity>
        <TouchableOpacity style={themedStyles.row} onPress={() => navigation.navigate('LegalDoc', { documentType: 'deletion' })}>
          <Feather name="trash-2" size={20} color="#4f46e5" style={themedStyles.icon} />
          <Text style={themedStyles.rowText}>Account Deletion Policy</Text>
        </TouchableOpacity>
        <TouchableOpacity style={themedStyles.row} onPress={() => navigation.navigate('LegalDoc', { documentType: 'guidelines' })}>
          <Feather name="users" size={20} color="#4f46e5" style={themedStyles.icon} />
          <Text style={themedStyles.rowText}>Community Guidelines</Text>
        </TouchableOpacity>
      </Section>

      {/* Logout button at the end */}
      <TouchableOpacity
        style={[themedStyles.row, {
          backgroundColor: theme === 'dark' ? '#18181b' : '#fff',
          marginTop: 40, marginBottom: 8
        }]}
        onPress={handleLogout}
      >
        <MaterialIcons name="logout" size={22} color="#ef4444" style={themedStyles.icon} />
        <Text style={[themedStyles.rowText, { color: '#ef4444' }]}>Logout</Text>
      </TouchableOpacity>

      {/* Delete Account */}
      <Section title="Delete Account">
        <TouchableOpacity
          style={[themedStyles.row, { backgroundColor: '#fee2e2' }]}
          onPress={() => {
            Alert.alert(
              'Delete Account',
              'Are you sure you want to delete your account? This action cannot be undone.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Proceed', style: 'destructive', onPress: () => setShowDeleteModal(true) },
              ]
            );
          }}
        >
          <MaterialIcons name="delete" size={22} color="#ef4444" style={themedStyles.icon} />
          <Text style={[themedStyles.rowText, { color: '#ef4444' }]}>Delete Account</Text>
        </TouchableOpacity>
      </Section>

      {/* Delete Account OTP Modal */}
      <Modal visible={showDeleteModal} animationType="slide" transparent>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center' }}>
          <View style={{ backgroundColor: theme === 'dark' ? '#18181b' : '#fff', borderRadius: 16, padding: 24, width: '85%' }}>
            <Text style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 8, color: theme === 'dark' ? '#f3f4f6' : '#1a1a2e' }}>Confirm Account Deletion</Text>
            <Text style={{ marginBottom: 16, color: theme === 'dark' ? '#a1a1aa' : '#6b7280' }}>
              Tap "Send OTP" to receive a 6-digit code on your registered email. Enter it below to permanently delete your account.
            </Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <TouchableOpacity onPress={handleRequestDeleteOtp} disabled={requestingOtp} style={{ paddingVertical: 10 }}>
                {requestingOtp ? (
                  <ActivityIndicator color="#4f46e5" />
                ) : (
                  <Text style={{ color: '#4f46e5', fontWeight: 'bold' }}>Send OTP</Text>
                )}
              </TouchableOpacity>
            </View>
            <TextInput
              placeholder="Enter 6-digit OTP"
              value={otp}
              onChangeText={setOtp}
              keyboardType="number-pad"
              maxLength={6}
              style={[themedStyles.input, { marginTop: 12 }]}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 8 }}>
              <TouchableOpacity onPress={() => { setShowDeleteModal(false); setOtp(''); }} style={{ marginRight: 16 }}>
                <Text style={{ color: '#6b7280', fontWeight: 'bold' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleConfirmDelete} disabled={deleting}>
                {deleting ? <ActivityIndicator color="#ef4444" /> : <Text style={{ color: '#ef4444', fontWeight: 'bold' }}>Confirm Delete</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    paddingHorizontal: 0,
  },
  dropdown: {
    borderColor: '#ddd',
    minHeight: 44,
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: '#f9fafb',
    zIndex: 1000,
  },
  dropdownContainer: {
    borderColor: '#ddd',
    borderRadius: 12,
    backgroundColor: '#fff',
    zIndex: 1000,
  },
  section: {
    marginTop: 28,
    paddingHorizontal: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a2e',
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  rowText: {
    fontSize: 16,
    color: '#1a1a2e',
    marginLeft: 16,
    fontWeight: '500',
  },
  icon: {
    width: 28,
    textAlign: 'center',
  },
  input: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
    fontSize: 16,
  },
});

const stylesDark = StyleSheet.create({
  ...styles,
  dropdown: {
    borderColor: '#444',
    minHeight: 44,
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: '#232336',
    zIndex: 1000,
  },
  dropdownContainer: {
    borderColor: '#444',
    borderRadius: 12,
    backgroundColor: '#232336',
    zIndex: 1000,
  },
  container: {
    ...styles.container,
    backgroundColor: '#18181b',
  },
  rowText: {
    ...styles.rowText,
    color: '#f3f4f6',
  },
  section: { ...styles.section },
  sectionTitle: { ...styles.sectionTitle, color: '#f3f4f6' },
});

export default SettingsScreen;