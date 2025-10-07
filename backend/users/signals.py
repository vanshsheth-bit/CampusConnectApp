from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import CustomUser, CustomCollegeSubmission

@receiver(post_save, sender=CustomUser)
def create_custom_college_submission_for_admin_created_users(sender, instance: CustomUser, created: bool, **kwargs):
    """
    Ensure admin-created users (or any code path bypassing the serializer) also
    contribute to CustomCollegeSubmission and can trigger auto-approval.
    - Only runs on create
    - Only when user has a free-text college_name and no FK college set
    - get_or_create prevents duplicates per user due to unique_together
    - Mirrors serializer logic: after creating the submission, re-check threshold
    """
    try:
        if not created:
            return
        college_name = (instance.college_name or '').strip()
        if not college_name:
            return
        if instance.college is not None:
            # Already linked to a College FK; nothing to submit
            return

        # Record a submission for this user/name if not present already
        submission, was_created = CustomCollegeSubmission.objects.get_or_create(
            college_name=college_name,
            submitted_by=instance,
            defaults={'is_approved': False}
        )

        # If we just created a submission, check if we should promote to College
        if was_created:
            should_add, similar_submissions = CustomCollegeSubmission.should_add_to_colleges(college_name, submitted_by=instance)
            if should_add and similar_submissions:
                CustomCollegeSubmission.approve_college(similar_submissions)
    except Exception:
        # Keep signal fail-safe; avoid raising in signal context
        import logging
        logging.getLogger(__name__).exception('Error in create_custom_college_submission_for_admin_created_users')


@receiver(post_save, sender=CustomCollegeSubmission)
def auto_approve_college_on_submission(sender, instance: CustomCollegeSubmission, created: bool, **kwargs):
    """
    When a CustomCollegeSubmission is created (e.g., via Django Admin),
    re-check the threshold and auto-approve the college if met.
    This also triggers backfill via approve_college().
    """
    try:
        if not created:
            return
        name = (instance.college_name or '').strip()
        if not name:
            return
        should_add, similar_submissions = CustomCollegeSubmission.should_add_to_colleges(
            name, submitted_by=instance.submitted_by
        )
        if should_add and similar_submissions:
            CustomCollegeSubmission.approve_college(similar_submissions)
    except Exception:
        import logging
        logging.getLogger(__name__).exception('Error in auto_approve_college_on_submission')
