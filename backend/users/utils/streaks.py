from datetime import date, timedelta

def handle_daily_checkin(user):
    today = date.today()
    if user.last_checkin_date == today:
        return (user.daily_streak, False)
    yesterday = today - timedelta(days=1)
    if user.last_checkin_date == yesterday:
        user.daily_streak += 1
        user.last_checkin_date = today
        user.save()
        return (user.daily_streak, True)
    # Not yesterday or never checked in
    user.daily_streak = 1
    user.last_checkin_date = today
    user.save()
    return (user.daily_streak, True) 