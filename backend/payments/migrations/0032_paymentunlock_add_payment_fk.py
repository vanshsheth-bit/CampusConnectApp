from django.db import migrations, models

class Migration(migrations.Migration):

    dependencies = [
        ('payments', '0031_cleanup_duplicate_payments'),
    ]

    operations = [
        migrations.AddField(
            model_name='paymentunlock',
            name='payment',
            field=models.ForeignKey(null=True, blank=True, to='payments.Payment', on_delete=models.SET_NULL, related_name='unlocks'),
        ),
    ]
