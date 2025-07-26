# Cashfree UPI Integration for CampusConnect

This document describes the integration of Cashfree UPI-only payment support in the CampusConnect mobile application.

## Overview

The integration provides UPI-only payment functionality using Cashfree's PG Checkout API, allowing users to:
- Unlock chat conversations with matched users
- Buy XP points
- Reveal hidden profiles

## Features

- ✅ UPI-only payment flow (no cards or wallets)
- ✅ Sandbox and production environment support
- ✅ Unique order ID generation
- ✅ Payment verification and callback handling
- ✅ Modern, user-friendly payment UI
- ✅ Integration with existing chat unlock and XP systems

## Backend Setup

### 1. Configuration

Update `backend/campusconnect/settings_razorpay.py` with your Cashfree credentials:

```python
# Cashfree Configuration
CASHFREE_APP_ID = "your_cashfree_app_id_here"
CASHFREE_SECRET_KEY = "your_cashfree_secret_key_here"
CASHFREE_API_URL = "https://sandbox.cashfree.com/pg"  # Use https://api.cashfree.com/pg for production
CASHFREE_WEB_URL = "https://sandbox.cashfree.com/pg"  # Use https://payments.cashfree.com for production
```

### 2. Database Migration

Run the following command to apply the Payment model changes:

```bash
cd backend
python manage.py makemigrations payments
python manage.py migrate
```

### 3. API Endpoints

The following endpoints are available:

- `POST /api/payments/cashfree/order/` - Create a new Cashfree order
- `POST /api/payments/cashfree/callback/` - Handle payment callbacks
- `POST /api/payments/confirm-payment/` - Confirm successful payments

## Frontend Integration

### 1. Payment Screen

The `CashfreePaymentScreen` component provides a complete UPI payment experience:

- Modern, card-based UI design
- UPI-only payment method indication
- Payment status tracking (pending/success/failed)
- Browser-based Cashfree checkout integration
- Automatic payment verification

### 2. Navigation

Add the payment screen to your navigation:

```typescript
// In AppNavigator.tsx
<Stack.Screen name="CashfreePayment" component={CashfreePaymentScreen} options={{ headerShown: false }} />
```

### 3. Usage Examples

#### Unlock Chat with Payment

```typescript
navigation.navigate('CashfreePayment', {
  amount: 2.99,
  target_user_id: userId,
  purpose: 'unlock_chat',
  target_username: username,
});
```

#### Buy XP Points

```typescript
navigation.navigate('CashfreePayment', {
  amount: 50,
  purpose: 'buy_xp',
});
```

#### Reveal Profile

```typescript
navigation.navigate('CashfreePayment', {
  amount: 1.99,
  target_user_id: userId,
  purpose: 'reveal_profile',
  target_username: username,
});
```

## Payment Flow

1. **Order Creation**: Backend creates a Cashfree order with unique ID
2. **Token Generation**: Payment session token is generated for frontend
3. **Checkout**: User is redirected to Cashfree Web Checkout (UPI only)
4. **Payment**: User completes UPI payment in browser
5. **Verification**: Backend verifies payment status with Cashfree
6. **Completion**: Payment is marked as successful and user benefits are activated

## Testing

### Sandbox Environment

1. Use sandbox Cashfree credentials
2. Test with UPI test accounts
3. Verify payment callbacks work correctly
4. Test payment failure scenarios

### Production Environment

1. Update configuration to production URLs
2. Use production Cashfree credentials
3. Test with real UPI payments
4. Monitor payment success rates

## Security Considerations

- All API calls are authenticated using Django REST Framework tokens
- Payment verification is done server-side
- Order IDs are unique and non-guessable
- Sensitive credentials are stored in environment variables

## Error Handling

The integration includes comprehensive error handling:

- Network connectivity issues
- Invalid payment amounts
- Failed payment verification
- Expired payment sessions
- Invalid order IDs

## Customization

### Payment Amounts

Update payment amounts in the relevant screens:
- Chat unlock: `WhoLikedYouScreen.tsx`
- XP purchase: `XPScreen.tsx`
- Profile reveal: Add to relevant screens

### UI Styling

The payment screen uses a modern design that can be customized:
- Colors and gradients in `CashfreePaymentScreen.tsx`
- Payment method indicators
- Success/failure states

### Payment Methods

Currently configured for UPI-only payments. To add other methods:
1. Update Cashfree order creation payload
2. Modify frontend payment method selection
3. Update payment verification logic

## Troubleshooting

### Common Issues

1. **Payment not completing**: Check Cashfree credentials and API URLs
2. **Order creation fails**: Verify backend configuration and database
3. **Payment verification fails**: Check callback handling and order status
4. **UI not loading**: Verify navigation setup and component imports

### Debug Logs

Enable debug logging in Django settings to troubleshoot payment issues:

```python
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'handlers': {
        'console': {
            'class': 'logging.StreamHandler',
        },
    },
    'loggers': {
        'payments': {
            'handlers': ['console'],
            'level': 'DEBUG',
        },
    },
}
```

## Support

For issues related to:
- Cashfree API: Contact Cashfree support
- Backend integration: Check Django logs and API responses
- Frontend integration: Check React Native console and network requests
- Payment verification: Verify order status in Cashfree dashboard

## Future Enhancements

Potential improvements:
- Webhook-based payment notifications
- Payment analytics and reporting
- Multiple payment method support
- Subscription-based payments
- Refund handling
- Payment dispute resolution 