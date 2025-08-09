from django.db import migrations, models

class Migration(migrations.Migration):
    dependencies = [
        ('payments', '0008_unlockconfig_amount_alter_unlockconfig_id_and_more'),
    ]

    operations = [
        migrations.AlterField(
            model_name='payment',
            name='payment_session_id',
            field=models.CharField(max_length=100, blank=True, null=True, db_index=True, unique=True),
        ),
    ]
