from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('matching', '0012_wholikedyou_half_revealed'),
    ]

    operations = [
        migrations.AddIndex(
            model_name='chatmessage',
            index=models.Index(fields=['match_id', 'timestamp'], name='chatmsg_match_ts_idx'),
        ),
        migrations.AddIndex(
            model_name='chatmessage',
            index=models.Index(fields=['sender', 'receiver', 'match_id', 'timestamp'], name='chatmsg_sr_match_ts_idx'),
        ),
    ]
