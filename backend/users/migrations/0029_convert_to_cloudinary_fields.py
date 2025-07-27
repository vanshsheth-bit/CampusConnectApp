from django.db import migrations
from cloudinary.models import CloudinaryField


class Migration(migrations.Migration):

    dependencies = [
        ('users', '0028_add_phone_field'),
    ]

    operations = [
        migrations.AlterField(
            model_name='customuser',
            name='profile_photo',
            field=CloudinaryField(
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
            ),
        ),
        migrations.AlterField(
            model_name='customuser',
            name='college_id_photo',
            field=CloudinaryField(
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
            ),
        ),
        migrations.AlterField(
            model_name='photo',
            name='image',
            field=CloudinaryField(
                'extra_photos',
                folder='extra_photos',
                transformation={
                    'width': 800,
                    'height': 800,
                    'crop': 'fill',
                    'quality': 'auto:good'
                }
            ),
        ),
    ] 