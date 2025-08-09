from django.db import migrations, models

class Migration(migrations.Migration):
    dependencies = [
        ('payments', '0005_add_currency_and_description_to_payment'),
    ]

    operations = [
        migrations.AddField(
            model_name='payment',
            name='payment_session_id',
            field=models.CharField(max_length=100, blank=True, null=True, db_index=True),
        ),
    ]
