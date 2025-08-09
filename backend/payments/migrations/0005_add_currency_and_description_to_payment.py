from django.db import migrations, models

class Migration(migrations.Migration):
    dependencies = [
        ('payments', '0004_payment_dodo_payment_id'),
    ]

    operations = [
        migrations.AddField(
            model_name='payment',
            name='currency',
            field=models.CharField(default='INR', max_length=10),
        ),
        migrations.AddField(
            model_name='payment',
            name='description',
            field=models.CharField(max_length=255, blank=True, null=True),
        ),
    ]
