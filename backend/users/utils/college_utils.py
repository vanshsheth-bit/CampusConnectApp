from fuzzywuzzy import fuzz
from users.models import College

# Alias dictionary for known nicknames and common variations
COLLEGE_ALIASES = {
    'vjti': 'Veermata Jijabai Technological Institute',
    'sakec': 'Shah & Anchor Kutchhi Engineering College',
    'dtu': 'Delhi Technological University',
    'iitb': 'Indian Institute of Technology Bombay',
    'iitd': 'Indian Institute of Technology Delhi',
    'du': 'Delhi University',
    'mit': 'Massachusetts Institute of Technology',
    'ucla': 'University of California, Los Angeles',
    'sjec': 'St. Joseph Engineering College',
    'iiitd': 'Indraprastha Institute of Information Technology Delhi',
}

def get_or_create_fuzzy_college(name: str) -> College:
    """
    Get or create a college with fuzzy matching to prevent duplicates.
    
    Args:
        name: College name from user input
        
    Returns:
        College instance (existing or newly created)
    """
    name = name.strip()
    if not name:
        raise ValueError("College name cannot be empty")
    
    # 1. Check exact match first
    try:
        return College.objects.get(name__iexact=name)
    except College.DoesNotExist:
        pass
    
    # 2. Check alias dictionary
    name_lower = name.lower()
    for alias, full_name in COLLEGE_ALIASES.items():
        if alias in name_lower or name_lower in alias:
            try:
                return College.objects.get(name__iexact=full_name)
            except College.DoesNotExist:
                pass
    
    # 3. Fuzzy match against existing colleges
    existing_colleges = College.objects.all()
    best_match = None
    best_ratio = 0
    
    for college in existing_colleges:
        # Use token_set_ratio for better matching of word order variations
        ratio = fuzz.token_set_ratio(name.lower(), college.name.lower())
        if ratio > best_ratio:
            best_ratio = ratio
            best_match = college
    
    # If we found a close match (threshold = 90), use it
    if best_ratio >= 90:
        return best_match
    
    # 4. Create new college if no match found
    return College.objects.create(name=name) 