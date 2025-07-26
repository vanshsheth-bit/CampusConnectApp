import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, SafeAreaView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

type LegalDocScreenProps = {
  navigation: any;
  route: {
    params: {
      documentType: 'terms' | 'privacy' | 'guidelines';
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

**Last Updated:** 2025-07-26

## 1. Acceptance of Terms
By accessing and using CampusConnect, you accept and agree to be bound by the terms and provision of this agreement.

## 2. User Eligibility
- You must be at least 18 years old to use CampusConnect
- You must provide accurate and complete information
- You are responsible for maintaining the security of your account

## 3. User Conduct
- Be respectful and treat others with kindness
- Do not harass, bully, or discriminate against other users
- Do not share inappropriate, offensive, or illegal content
- Do not impersonate others or create fake profiles

## 4. Privacy and Data
- We collect and process your data as described in our Privacy Policy
- You consent to our data practices by using the app
- We implement security measures to protect your information

## 5. Payments and XP
- All payments are processed securely via Razorpay
- XP points are earned through various activities
- Payment terms and refunds are subject to our Refund Policy

## 6. Intellectual Property
- CampusConnect and its content are protected by copyright
- You retain rights to your user-generated content
- You grant us license to use your content within the app

## 7. Termination
- We may terminate or suspend your account for violations
- You may delete your account at any time
- Some terms survive account termination

## 8. Disclaimers
- CampusConnect is provided "as is"
- We do not guarantee uninterrupted service
- We are not responsible for user interactions or meetings

## 9. Limitation of Liability
- Our liability is limited to the amount you paid us
- We are not liable for indirect or consequential damages

## 10. Changes to Terms
- We may update these terms from time to time
- Continued use constitutes acceptance of new terms
- We will notify users of significant changes

## Contact
For questions about these terms: campusconnect200528@gmail.com`
        };
      case 'privacy':
        return {
          title: 'Privacy Policy',
          content: `# Privacy Policy

**Last Updated:** 2025-07-26

## Information We Collect

### Personal Information
- Name, email, phone number
- Profile information (photos, bio, preferences)
- College and academic details
- Payment information (processed securely via Razorpay)

### Usage Information
- App usage patterns and interactions
- Messages and communications
- Location data (if permitted)
- Device information and logs

## How We Use Your Information

### Primary Uses
- Provide and maintain CampusConnect services
- Match you with other users
- Process payments and transactions
- Send notifications and updates

### Secondary Uses
- Improve our services and user experience
- Analyze usage patterns and trends
- Prevent fraud and ensure security
- Comply with legal obligations

## Information Sharing

### We Share With
- Other users (as part of the matching process)
- Service providers (payment processors, hosting)
- Legal authorities (when required by law)

### We Do Not Share
- Your payment details (handled by Razorpay)
- Private messages (unless required by law)
- Personal information with third parties for marketing

## Data Security
- We implement industry-standard security measures
- Data is encrypted in transit and at rest
- Regular security audits and updates
- Limited access to personal information

## Your Rights
- Access and update your personal information
- Delete your account and associated data
- Opt out of certain communications
- Request data portability

## Data Retention
- We retain data while your account is active
- Deleted accounts are permanently removed within 30 days
- Some data may be retained for legal compliance

## Payment Security
- Payment processing handled by Razorpay
- We do not store payment card information
- All transactions are encrypted and secure

## Children's Privacy
- CampusConnect is not intended for users under 18
- We do not knowingly collect data from children
- Contact us if you believe we have collected child data

## International Transfers
- Data may be processed in different countries
- We ensure adequate protection for international transfers
- Compliance with applicable data protection laws

## Changes to Privacy Policy
- We may update this policy from time to time
- Significant changes will be notified to users
- Continued use constitutes acceptance of changes

## Contact Us
- **Email:** campusconnect200528@gmail.com
- **Business:** CampusConnect
- **Support:** Available through in-app chat`
        };
      case 'guidelines':
        return {
          title: 'Community Guidelines',
          content: `# Community Guidelines

**Last Updated:** 2025-07-26

Welcome to CampusConnect! To keep our community safe, respectful, and enjoyable for everyone, please follow these guidelines:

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
- You must be 18 years or older to use CampusConnect.
- Do not misrepresent your age.

## 6. Reporting and Enforcement
- Use the in-app reporting tools to flag violations.
- Repeated or severe violations may result in account suspension or ban.

## 7. Respect Boundaries
- No unwanted advances or repeated messaging after being declined.
- Consent is required for all interactions.

## 8. Legal Compliance
- Follow all applicable laws and regulations.
- Do not use CampusConnect for illegal activities.

**We reserve the right to update these guidelines at any time. Continued use of CampusConnect constitutes acceptance of the latest guidelines.**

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