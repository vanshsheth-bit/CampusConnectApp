from django.db import migrations
import cloudinary.models

class Migration(migrations.Migration):
    dependencies = [
        ('users', '0001_initial'),  # Update to your latest migration
    ]

    operations = [
        migrations.AlterField(
            model_name='customuser',
            name='blurred_profile_photo',
            field=cloudinary.models.CloudinaryField(
                blank=True,
                max_length=255,
                null=True,
                verbose_name='image',
                folder='profile_photos/blurred_profile_photos'
            ),
        ),
    ]
