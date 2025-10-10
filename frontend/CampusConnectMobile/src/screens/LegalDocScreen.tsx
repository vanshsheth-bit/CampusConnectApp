import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, SafeAreaView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

type LegalDocScreenProps = {
  navigation: any;
  route: {
    params: {
      documentType: 'terms' | 'privacy' | 'guidelines' | 'deletion';
    };
  };
};

const LegalDocScreen: React.FC<LegalDocScreenProps> = ({ navigation, route }) => {
  const { documentType } = route.params;
  const { theme } = useTheme();
  const themedStyles = theme === 'dark' ? stylesDark : styles;

  const getDocumentContent = () => {
    switch (documentType) {
      case 'terms':
        return {
          title: 'Terms and Conditions',
          content: `# Terms and Conditions

Last Updated: 2025-07-26

1) Acceptance of Terms
- By using Flingle, you agree to these terms.

2) User Eligibility
- You must be 18+.
- Provide accurate information and keep your account secure.

3) User Conduct
- Be respectful; no harassment or illegal content.
- Do not impersonate others.

4) Privacy and Data
- We process data as described in our Privacy Policy.
- We apply security measures to protect your information.

5) Payments and XP
- XP points are earned via in-app activities.
- Payments and refunds follow our Refund Policy.

6) Contact
- Email: campusconnect200528@gmail.com
`
        };
      case 'privacy':
        return {
          title: 'Privacy Policy',
          content: `# Privacy Policy

Last Updated: 2025-07-26

Information We Collect
- Personal info (name, email, profile, college/year)
- Usage data (app interactions, logs)
- Payment status metadata (processed by Dodo Payments)

How We Use Information
- To provide and improve the app
- To enable matching, chat, notifications, and payments

Sharing
- With service providers (hosting, payments) as needed
- With authorities when required by law

Security
- We apply reasonable technical and organizational measures

Retention
- We retain data while your account is active and for legal obligations

Your Rights
- Access, update, or delete your data per app features and law

Contact
- Email: campusconnect200528@gmail.com
`
        };
      case 'deletion':
        return {
          title: 'Account Deletion Policy',
          content: `# Account Deletion Policy

Last Updated: 2025-07-26

How to Delete Your Account
- Settings → Delete Account → Send OTP → Enter OTP → Confirm.

What Happens When You Delete
- Your account and profile data are permanently removed within 30 days.
- Some records may be retained to comply with legal obligations.

Restoration
- Deletion is permanent. You can sign up again as a new account.

Contact
- Email: campusconnect200528@gmail.com
`
        };
      case 'guidelines':
        return {
          title: 'Community Guidelines',
          content: `# Community Guidelines
**Last Updated:** 2025-07-26

Welcome to Flingle! To keep our community safe, respectful, and enjoyable for everyone, please follow these guidelines:

## 1. Be Respectful
- Treat all users with kindness and respect.
- No harassment, bullying, hate speech, or discrimination.
- Do not threaten, intimidate, or abuse others.

## 2. Authenticity
- Use your real identity and accurate information.
- Do not impersonate others or create fake profiles.
- Do not use someone else's photos or information.

## 3. Safety First
- Never share your password or sensitive information.
- Report suspicious or inappropriate behavior immediately.
- Meet in public places if you choose to meet someone in person.

## 4. No Inappropriate Content
- Do not share sexually explicit, violent, or offensive content.
- No nudity, pornography, or graphic violence.
- No spam, scams, or commercial promotions.

## 5. Age Restrictions
- You must be 18 years or older to use Flingle.
- Do not misrepresent your age.

## 6. Reporting and Enforcement
- Use the in-app reporting tools to flag violations.
- Repeated or severe violations may result in account suspension or ban.

## 7. Respect Boundaries
- No unwanted advances or repeated messaging after being declined.
- Consent is required for all interactions.

## 8. Legal Compliance
- Follow all applicable laws and regulations.
- Do not use Flingle for illegal activities.

**We reserve the right to update these guidelines at any time. Continued use of Flingle constitutes acceptance of the latest guidelines.**

For questions or to report violations, contact: campusconnect200528@gmail.com`
        };
      default:
        return {
          title: 'Document',
          content: 'Document not found.'
        };
    }
  };

  const document = getDocumentContent();

  return (
    <SafeAreaView style={themedStyles.container}>
      {/* Header */}
      <View style={themedStyles.header}>
        <TouchableOpacity 
          onPress={() => navigation.goBack()}
          style={themedStyles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color={theme === 'dark' ? '#f3f4f6' : '#1a1a2e'} />
        </TouchableOpacity>
        <Text style={themedStyles.headerTitle}>{document.title}</Text>
        <View style={themedStyles.placeholder} />
      </View>

      {/* Content */}
      <ScrollView 
        style={themedStyles.content} 
        contentContainerStyle={themedStyles.contentContainer}
        showsVerticalScrollIndicator={true}
      >
        <Text style={themedStyles.documentText}>{document.content}</Text>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    //bottom:-20,
    paddingTop: Platform.OS === 'ios' ? 8 : 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    backgroundColor: '#fff',
  },
  backButton: {
    padding: 8,
    bottom: -15,
  },
  headerTitle: {
    fontSize: 18,
    bottom:-15,
    fontWeight: '600',
    color: '#1a1a2e',
  },
  placeholder: {
    width: 40,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    paddingBottom: 100, // Extra padding to avoid navigation overlap
  },
  documentText: {
    fontSize: 16,
    lineHeight: 26,
    color: '#374151',
  },
});

const stylesDark = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#18181b',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    paddingTop: Platform.OS === 'ios' ? 8 : 16,
    borderBottomWidth: 1,
    borderBottomColor: '#374151',
    backgroundColor: '#18181b',
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#f3f4f6',
  },
  placeholder: {
    width: 40,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    paddingBottom: 100, // Extra padding to avoid navigation overlap
  },
  documentText: {
    fontSize: 16,
    lineHeight: 26,
    color: '#d1d5db',
  },
});

export default LegalDocScreen; 