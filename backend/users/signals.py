import logging
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import College, CustomUser, CollegeDomain

logger = logging.getLogger(__name__)


@receiver(post_save, sender=College)
def backfill_user_college_on_college_create(sender, instance: College, created: bool, **kwargs):
    """When a College is created/updated, backfill existing users' FK where
    users have only college_name set and FK is null.
    """
    try:
        # Match users by college_name (case-insensitive) who don't have FK set
        qs = CustomUser.objects.filter(college__isnull=True, college_name__iexact=instance.name)
        updated = qs.update(college=instance)
        if updated:
            logger.info(
                "Backfilled college FK for %s users to college '%s' (id=%s)",
                updated, instance.name, instance.id
            )
    except Exception as e:
        logger.error("Error backfilling users for college '%s': %s", instance.name, e)


@receiver(post_save, sender=CollegeDomain)
def backfill_user_college_on_domain_verified(sender, instance: CollegeDomain, created: bool, **kwargs):
    """If a CollegeDomain becomes verified and maps to a known College name,
    backfill users' college FK by matching college_name to the College.
    """
    try:
        if instance.is_verified:
            if instance.college_name:
                try:
                    college = College.objects.get(name__iexact=instance.college_name.strip())
                except College.DoesNotExist:
                    college = None

                if college is not None:
                    qs = CustomUser.objects.filter(college__isnull=True, college_name__iexact=college.name)
                    updated = qs.update(college=college)
                    if updated:
                        logger.info(
                            "Backfilled college FK for %s users via verified domain '%s' to college '%s' (id=%s)",
                            updated, instance.domain, college.name, college.id
                        )

            users_qs = CustomUser.objects.filter(
                email__iendswith='@' + instance.domain.lower().strip(),
                email_verified=True,
                gender_conflict_flag=False,
                is_verified=False,
            )
            auto_verified = users_qs.update(domain_not_verified=False, is_verified=True)
            if auto_verified:
                logger.info(
                    "Auto-verified %s user(s) for now-verified domain '%s' based on OTP-verified emails",
                    auto_verified, instance.domain
                )
    except Exception as e:
        logger.error("Error backfilling on domain '%s': %s", instance.domain, e)
