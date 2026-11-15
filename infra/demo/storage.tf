# Attachments (INFRA-03), set up as apps/backend/README.md, "Production storage: a
# private S3 bucket", steps 1 to 8, and the deployment bucket the releases come from.

locals {
  account_id         = data.aws_caller_identity.current.account_id
  attachments_prefix = "csrm/attachments/"
}

resource "aws_kms_key" "attachments" {
  description             = "IdamBox Demo attachments"
  enable_key_rotation     = true
  deletion_window_in_days = 7
}

resource "aws_kms_alias" "attachments" {
  name          = "alias/idambox-demo-attachments"
  target_key_id = aws_kms_key.attachments.key_id
}

resource "aws_s3_bucket" "attachments" {
  bucket = "idambox-demo-attachments-${local.account_id}"
  # Synthetic data only: destroying the stack may take the files with it.
  force_destroy = true
}

resource "aws_s3_bucket" "deploy" {
  bucket        = "idambox-demo-deploy-${local.account_id}"
  force_destroy = true
}

# Steps 1 and 2: no public access, and ACLs disabled.
resource "aws_s3_bucket_public_access_block" "private" {
  for_each = { attachments = aws_s3_bucket.attachments.id, deploy = aws_s3_bucket.deploy.id }

  bucket                  = each.value
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "private" {
  for_each = { attachments = aws_s3_bucket.attachments.id, deploy = aws_s3_bucket.deploy.id }

  bucket = each.value
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

# Step 3: SSE-KMS with the key CSRM names.
resource "aws_s3_bucket_server_side_encryption_configuration" "attachments" {
  bucket = aws_s3_bucket.attachments.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = aws_kms_key.attachments.arn
    }
    bucket_key_enabled = true
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "deploy" {
  bucket = aws_s3_bucket.deploy.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# Step 4.
resource "aws_s3_bucket_versioning" "attachments" {
  bucket = aws_s3_bucket.attachments.id
  versioning_configuration {
    status = "Enabled"
  }
}

# Step 5: never expire current objects, never archive them.
resource "aws_s3_bucket_lifecycle_configuration" "attachments" {
  bucket = aws_s3_bucket.attachments.id

  rule {
    id     = "attachments"
    status = "Enabled"

    filter {
      prefix = local.attachments_prefix
    }

    noncurrent_version_expiration {
      noncurrent_days = 30
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }

  depends_on = [aws_s3_bucket_versioning.attachments]
}

resource "aws_s3_bucket_lifecycle_configuration" "deploy" {
  bucket = aws_s3_bucket.deploy.id

  rule {
    id     = "releases"
    status = "Enabled"

    filter {
      prefix = "releases/"
    }

    expiration {
      days = 90
    }
  }
}

# Step 8: plain HTTP refused on both buckets.
data "aws_iam_policy_document" "tls_only" {
  for_each = { attachments = aws_s3_bucket.attachments.arn, deploy = aws_s3_bucket.deploy.arn }

  statement {
    sid     = "DenyInsecureTransport"
    effect  = "Deny"
    actions = ["s3:*"]
    resources = [
      each.value,
      "${each.value}/*",
    ]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

resource "aws_s3_bucket_policy" "tls_only" {
  for_each = { attachments = aws_s3_bucket.attachments.id, deploy = aws_s3_bucket.deploy.id }

  bucket = each.value
  policy = data.aws_iam_policy_document.tls_only[each.key].json

  depends_on = [aws_s3_bucket_public_access_block.private]
}
