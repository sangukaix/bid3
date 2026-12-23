from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from .models import BidNotice, BidProposal, SavedBid
from .test_proposal_pdf import source_pdf


class ProposalPagePreviewTests(TestCase):
    def test_actual_pdf_pages_owner_guard_bounds_and_original_preserved(self):
        with TemporaryDirectory() as directory, override_settings(MEDIA_ROOT=directory):
            owner = get_user_model().objects.create_user(username="page-owner")
            other = get_user_model().objects.create_user(username="page-other")
            notice = BidNotice.objects.create(bid_ntce_no="PAGE-001", title="교육", business_type="용역")
            saved = SavedBid.objects.create(user=owner, bid_notice=notice)
            proposal = BidProposal.objects.create(saved_bid=saved, output_format="pptx", revision_plan={"status": "draft"})
            proposal.generated_file.save("source.pptx", SimpleUploadedFile("source.pptx", b"unchanged source"))
            pdf = Path(directory) / "preview.pdf"
            pdf.write_bytes(source_pdf())
            client = APIClient()
            base = "/api/bids/PAGE-001/proposal/preview/pages/"
            self.assertIn(client.get(base + "1/").status_code, (401, 403))
            with patch("bids.services.proposal_preview.create_proposal_preview", return_value=pdf) as convert:
                client.force_authenticate(other)
                self.assertEqual(client.get(base + "1/").status_code, 404)
                convert.assert_not_called()
                client.force_authenticate(owner)
                images = []
                for page in (1, 2):
                    response = client.get(base + f"{page}/")
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response["Cache-Control"], "private, no-store")
                    pixels = b"".join(response.streaming_content)
                    response.close()
                    with Image.open(BytesIO(pixels)) as image:
                        self.assertEqual(image.format, "PNG")
                        self.assertEqual(image.size, (1440, 810))
                    images.append(pixels)
                self.assertNotEqual(images[0], images[1])
                self.assertEqual(client.get(base + "0/").status_code, 400)
                self.assertEqual(client.get(base + "3/").status_code, 400)
                pdf.write_bytes(b"invalid PDF")
                self.assertEqual(client.get(base + "1/").status_code, 400)
                proposal.revision_plan = {"status": "generating"}
                proposal.save()
                convert.reset_mock()
                self.assertEqual(client.get(base + "1/").status_code, 409)
                convert.assert_not_called()
            self.assertEqual(Path(proposal.generated_file.path).read_bytes(), b"unchanged source")
