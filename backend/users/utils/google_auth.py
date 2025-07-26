import re
from django.conf import settings
from users.models import CollegeDomain

def is_college_email(email):
    """
    Check if email is from a college domain.
    Allows .edu, .ac.in, .edu.in domains or verified college domains.
    """
    if not email or '@' not in email:
        return False
    
    domain = email.split('@')[1].lower()
    
    # Allow common college domains
    college_suffixes = ['.edu', '.ac.in', '.edu.in']
    if any(domain.endswith(suffix) for suffix in college_suffixes):
        return True
    
    # Check verified college domains
    try:
        CollegeDomain.objects.get(domain=domain, is_verified=True)
        return True
    except CollegeDomain.DoesNotExist:
        pass
    
    return False

def verify_google_token(id_token):
    """
    Verify Google ID token and extract user info.
    Returns (success, user_info) where user_info contains email, name, picture.
    """
    try:
        from google.oauth2 import id_token
        from google.auth.transport import requests
        
        # Verify the token
        idinfo = id_token.verify_oauth2_token(
            id_token, 
            requests.Request(), 
            settings.GOOGLE_CLIENT_ID
        )
        
        # Check if token is valid
        if idinfo['iss'] not in ['accounts.google.com', 'https://accounts.google.com']:
            return False, "Invalid token issuer"
        
        # Check if email is verified
        if not idinfo.get('email_verified', False):
            return False, "Email not verified by Google"
        
        # Extract user info
        user_info = {
            'email': idinfo['email'],
            'name': idinfo.get('name', ''),
            'picture': idinfo.get('picture', ''),
            'given_name': idinfo.get('given_name', ''),
            'family_name': idinfo.get('family_name', '')
        }
        
        return True, user_info
        
    except Exception as e:
        return False, f"Token verification failed: {str(e)}" 