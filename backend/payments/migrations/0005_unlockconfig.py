from django.db import migrations, models

class Migration(migrations.Migration):

    dependencies = [
        ('payments', '0004_payment_dodo_payment_id'),
    ]

    operations = [
        migrations.CreateModel(
            name='UnlockConfig',
            fields=[
                ('id', models.AutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(max_length=64, unique=True)),
                ('value', models.CharField(max_length=255)),
            ],
        ),
    ]
