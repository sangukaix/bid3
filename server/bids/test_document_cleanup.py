from pathlib import Path
from tempfile import TemporaryDirectory

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import transaction
from django.test import TestCase

from .models import CompanyDocument


class DocumentCleanupTests(TestCase):
    def test_delete_cleans_only_committed_document_and_its_private_cache(self):
        user = get_user_model().objects.create_user(username="cleanup")
        with TemporaryDirectory() as root, self.settings(MEDIA_ROOT=root):
            document = CompanyDocument.objects.create(
                user=user, document_type="proposal", original_name="example.pdf",
                file=SimpleUploadedFile("example.pdf", b"example"),
            )
            original = Path(document.file.path)
            cache = Path(root) / "company_materials" / f"user_{user.pk}" / f"document_{document.pk}"
            derivative = cache / "digest" / "version" / "source.pdf"
            derivative.parent.mkdir(parents=True)
            derivative.write_bytes(b"original document")
            sibling = cache.parent / "document_999" / "catalog.json"
            sibling.parent.mkdir()
            sibling.write_text("other document")

            with self.captureOnCommitCallbacks(execute=True):
                with transaction.atomic():
                    CompanyDocument.objects.get(pk=document.pk).delete()
                    transaction.set_rollback(True)
            self.assertTrue(original.exists())
            self.assertTrue(derivative.exists())
            with self.captureOnCommitCallbacks(execute=True):
                CompanyDocument.objects.filter(pk=document.pk).delete()
                self.assertTrue(original.exists())
                self.assertTrue(derivative.exists())
            self.assertFalse(original.exists())
            self.assertFalse(cache.exists())
            self.assertTrue(sibling.exists())

    def test_company_document_cleanup_keeps_other_owner_upload(self):
        user = get_user_model().objects.create_user(username="uploader")
        other = get_user_model().objects.create_user(username="owner")
        with TemporaryDirectory() as root, self.settings(MEDIA_ROOT=root):
            document = CompanyDocument.objects.create(
                user=other, document_type="proposal", original_name="other.pdf",
                file=SimpleUploadedFile("other.pdf", b"other"),
            )
            wrong_link = CompanyDocument.objects.create(
                user=user, document_type="proposal", original_name="other.pdf", file=document.file.name,
            )
            with self.captureOnCommitCallbacks(execute=True):
                wrong_link.delete()
            self.assertTrue(Path(document.file.path).exists())
