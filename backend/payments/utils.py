import razorpay
import logging
import requests
import json
import uuid
from django.conf import settings
from .models import Payment

def create_razorpay_order(user, amount_in_rupees):
    try:
        client = razorpay.Client(auth=(settings.RAZORPAY_API_KEY, settings.RAZORPAY_API_SECRET))
        amount_paise = int(amount_in_rupees * 100)
        order_data = {
            'amount': amount_paise,
            'currency': 'INR',
            'payment_capture': 1,
            'notes': {
                'user_id': user.id,
                'username': user.username,
            }
        }
        order = client.order.create(data=order_data)
        return {
            'order_id': order['id'],
            'amount': order['amount'],
            'currency': order['currency'],
            'status': order['status'],
        }
    except Exception as e:
        logging.error(f"Razorpay order creation failed: {e}")
        return None

def create_cashfree_order(user, amount_in_rupees):
    """Create a Cashfree order for UPI payments"""
    try:
        order_id = f"order_{uuid.uuid4().hex[:16]}"
        
        headers = {
            'x-client-id': settings.CASHFREE_APP_ID,
            'x-client-secret': settings.CASHFREE_SECRET_KEY,
            'x-api-version': '2022-09-01',
            'Content-Type': 'application/json'
        }
        
        # Create order
        order_payload = {
            "order_id": order_id,
            "order_amount": float(amount_in_rupees),
            "order_currency": "INR",
            "customer_details": {
                "customer_id": str(user.id),
                "customer_name": user.username,
                "customer_email": user.email,
                "customer_phone": "9999999999"
            },
            "order_meta": {
                "return_url": "https://yourapp.com/payment/return",
                "notify_url": "https://yourapi.com/payment/webhook"
            }
        }
        
        logging.info(f"Creating Cashfree order with payload: {order_payload}")
        
        order_response = requests.post(
            f"{settings.CASHFREE_API_URL}/orders",
            headers=headers,
            json=order_payload,
            timeout=30
        )
        
        logging.info(f"Order creation response status: {order_response.status_code}")
        logging.info(f"Order creation response: {order_response.text}")
        
        if order_response.status_code == 200:
            data = order_response.json()
            payment_session_id = data.get('payment_session_id')
            payments_url = None
            if 'payments' in data and isinstance(data['payments'], dict):
                payments_url = data['payments'].get('url')
            
            if not payment_session_id:
                logging.error("No payment session ID received from Cashfree")
                return None
            
            # Save order to database
            Payment.objects.create(
                user=user,
                amount=amount_in_rupees,
                payment_gateway='cashfree',
                cashfree_order_id=order_id,
                status='pending'
            )
            
            return {
                'order_id': order_id,
                'amount': float(amount_in_rupees),
                'currency': 'INR',
                'status': 'ACTIVE',
                'payment_session_id': payment_session_id,
                'payments_url': payments_url,
                'cashfree_app_id': settings.CASHFREE_APP_ID,
                # Return the correct checkout URL format
                'checkout_url': f"https://sandbox.cashfree.com/pg/orders/{order_id}/payments?appId={settings.CASHFREE_APP_ID}"
            }
        else:
            logging.error(f"Cashfree order creation failed: {order_response.text}")
            return None
            
    except Exception as e:
        logging.error(f"Cashfree order creation failed: {e}")
        return None

def generate_cashfree_token(order_id):
    """Generate Cashfree payment token for frontend"""
    try:
        # Get the order to get the correct amount
        payment = Payment.objects.get(cashfree_order_id=order_id)
        
        headers = {
            'x-client-id': settings.CASHFREE_APP_ID,
            'x-client-secret': settings.CASHFREE_SECRET_KEY,
            'x-api-version': '2023-08-01',
            'Content-Type': 'application/json'
        }
        
        payload = {
            "order_id": order_id,
            "order_amount": float(payment.amount),
            "order_currency": "INR"
        }
        
        # Use the correct endpoint for payment session creation
        response = requests.post(
            f"{settings.CASHFREE_API_URL}/sessions",
            headers=headers,
            json=payload
        )
        
        if response.status_code == 200:
            data = response.json()
            return data.get('payment_session_id')
        else:
            logging.error(f"Cashfree token generation failed: {response.text}")
            return None
            
    except Exception as e:
        logging.error(f"Cashfree token generation failed: {e}")
        return None

def verify_cashfree_payment(order_id):
    """Verify Cashfree payment status"""
    try:
        headers = {
            'x-client-id': settings.CASHFREE_APP_ID,
            'x-client-secret': settings.CASHFREE_SECRET_KEY,
            'x-api-version': '2022-09-01'
        }
        
        response = requests.get(
            f"{settings.CASHFREE_API_URL}/orders/{order_id}",
            headers=headers
        )
        
        if response.status_code == 200:
            data = response.json()
            return data.get('order_status') == 'PAID'
        else:
            logging.error(f"Cashfree payment verification failed: {response.text}")
            return False
            
    except Exception as e:
        logging.error(f"Cashfree payment verification failed: {e}")
        return False 