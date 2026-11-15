# What the instance reads at deploy time (EDGE-04). Terraform writes only the settings
# it knows, as plain String parameters under config/. Secrets are SecureStrings under
# secrets/, written by `node infra/demo/demo.mjs secrets`, so no secret is in the state.

locals {
  parameter_path = "/idambox/demo"
  demo_config = {
    IDAMBOX_REGISTRY              = "${local.account_id}.dkr.ecr.${var.region}.amazonaws.com"
    IDAMBOX_PRIVATE_S3_BUCKET     = aws_s3_bucket.attachments.bucket
    IDAMBOX_PRIVATE_S3_REGION     = var.region
    IDAMBOX_PRIVATE_S3_KMS_KEY_ID = aws_kms_key.attachments.arn
    IDAMBOX_DEPLOY_BUCKET         = aws_s3_bucket.deploy.bucket
  }
}

resource "aws_ssm_parameter" "config" {
  for_each = local.demo_config

  name  = "${local.parameter_path}/config/${each.key}"
  type  = "String"
  value = each.value
}
