from django.db import migrations

def cleanup_duplicate_payments(apps, schema_editor):
    Payment = apps.get_model('payments', 'Payment')
    from django.db.models import Count

    # Find all session IDs with duplicates
    duplicates = (
        Payment.objects.values('payment_session_id')
        .annotate(count=Count('id'))
        .filter(payment_session_id__isnull=False, count__gt=1)
    )
    for dup in duplicates:
        session_id = dup['payment_session_id']
        payments = Payment.objects.filter(payment_session_id=session_id).order_by('-created_at')
        # Keep the most recent Payment with description (if any), else the most recent
        payment_to_keep = payments.filter(description__isnull=False).order_by('-created_at').first() or payments.first()
        for p in payments:
            if p.id != payment_to_keep.id:
                p.delete()

class Migration(migrations.Migration):
    dependencies = [
        ('payments', '0030_alter_payment_payment_session_id'),
    ]

    operations = [
        migrations.RunPython(cleanup_duplicate_payments),
    ]
