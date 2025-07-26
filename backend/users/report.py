from django.db import models
from .models import CustomUser

class Report(models.Model):
    reporter = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name="reports_sent")
    reported = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name="reports_received")
    reason = models.CharField(max_length=255)
    message = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('reporter', 'reported')

    def __str__(self):
        return f"{self.reporter} reported {self.reported} for {self.reason} at {self.created_at}" 