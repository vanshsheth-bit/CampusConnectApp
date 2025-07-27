from django.db import migrations, models
from django.conf import settings

# Conditionally import CloudinaryField based on settings
try:
    from cloudinary.models import CloudinaryField
    CLOUDINARY_AVAILABLE = hasattr(settings, 'CLOUDINARY_STORAGE') and settings.CLOUDINARY_STORAGE is not None
except ImportError:
    CLOUDINARY_AVAILABLE = False

# Define field types based on Cloudinary availability
if CLOUDINARY_AVAILABLE:
    ProfilePhotoField = lambda: CloudinaryField(
        'profile_photos',
        blank=True,
        null=True,
        folder='profile_photos',
        transformation={
            'width': 500,
            'height': 500,
            'crop': 'fill',
            'quality': 'auto:good'
        }
    )
    CollegeIdPhotoField = lambda: CloudinaryField(
        'college_id_photos',
        blank=True,
        null=True,
        folder='college_id_photos',
        transformation={
            'width': 800,
            'height': 600,
            'crop': 'fit',
            'quality': 'auto:good'
        }
    )
    ExtraPhotoField = lambda: CloudinaryField(
        'extra_photos',
        folder='extra_photos',
        transformation={
            'width': 800,
            'height': 800,
            'crop': 'fill',
            'quality': 'auto:good'
        }
    )
else:
    ProfilePhotoField = lambda: models.ImageField(upload_to='profile_photos/', null=True, blank=True)
    CollegeIdPhotoField = lambda: models.ImageField(upload_to='college_ids/', null=True, blank=True)
    ExtraPhotoField = lambda: models.ImageField(upload_to='extra_photos/')


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0028_add_phone_field'),
    ]

    operations = [
        migrations.AlterField(
            model_name='customuser',
            name='profile_photo',
            field=ProfilePhotoField(),
        ),
        migrations.AlterField(
            model_name='customuser',
            name='college_id_photo',
            field=CollegeIdPhotoField(),
        ),
        migrations.AlterField(
            model_name='photo',
            name='image',
            field=ExtraPhotoField(),
        ),
    ] 