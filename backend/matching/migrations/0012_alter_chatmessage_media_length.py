# Generated manually

from django.db import migrations, models
import cloudinary.models


class Migration(migrations.Migration):

    dependencies = [
        ('matching', '0011_alter_chatmessage_media'),
    ]

    operations = [
        migrations.AlterField(
            model_name='chatmessage',
            name='media',
            field=cloudinary.models.CloudinaryField(blank=True, max_length=500, null=True, verbose_name='media'),
        ),
    ]