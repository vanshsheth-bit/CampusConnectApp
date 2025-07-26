import uuid
import logging
import requests
from django.conf import settings
from .models import Payment

def create_razorpay_order(user, amount_in_rupees):
    """Create a Razorpay order"""
    try:
        # Generate unique order ID
        order_id = f"order_{uuid.uuid4().hex[:16]}"
        
        # Prepare order data for Razorpay
        order_data = {
            'amount': int(amount_in_rupees * 100),  # Razorpay expects amount in paise
            'currency': 'INR',
            'receipt': order_id,
            'notes': {
                'user_id': str(user.id),
                'username': user.username
            }
        }
        
        # Create order via Razorpay API
        response = requests.post(
            'https://api.razorpay.com/v1/orders',
            auth=(settings.RAZORPAY_API_KEY, settings.RAZORPAY_API_SECRET),
            json=order_data
        )
        
        if response.status_code == 200:
            razorpay_order = response.json()
            
            # Save payment record
            Payment.objects.create(
                user=user,
                amount=amount_in_rupees,
                currency='INR',
                status='pending',
                payment_gateway='razorpay',
                razorpay_order_id=razorpay_order['id'],
            )
            
            return {
                'order_id': razorpay_order['id'],
                'amount': amount_in_rupees,
                'currency': 'INR',
                'status': 'created'
            }
        else:
            logging.error(f"Razorpay order creation failed: {response.text}")
            return None
            
    except Exception as e:
        logging.error(f"Razorpay order creation failed: {e}")
        return None 