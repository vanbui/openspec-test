# The one demo instance, its role and its Elastic IP.

# Amazon Linux 2023 for x86_64, the only supported architecture.
data "aws_ssm_parameter" "al2023" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64"
}

data "aws_iam_policy_document" "ec2_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "instance" {
  name               = "idambox-demo-instance"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume.json
}

# Session Manager and Run Command only (INFRA-02), without the managed
# AmazonSSMManagedInstanceCore policy's ssm:GetParameter(s) on every parameter in
# the account. The demo's own statements follow in demo_access.
data "aws_iam_policy_document" "session_manager" {
  statement {
    sid = "SystemsManagerAgent"
    actions = [
      "ssm:UpdateInstanceInformation",
      "ssm:ListInstanceAssociations",
      "ssm:DescribeAssociation",
      "ssm:UpdateInstanceAssociationStatus",
      "ssm:GetDocument",
      "ssm:DescribeDocument",
    ]
    resources = ["*"]
  }

  statement {
    sid = "SessionsAndCommands"
    actions = [
      "ssmmessages:CreateControlChannel",
      "ssmmessages:CreateDataChannel",
      "ssmmessages:OpenControlChannel",
      "ssmmessages:OpenDataChannel",
      "ec2messages:AcknowledgeMessage",
      "ec2messages:DeleteMessage",
      "ec2messages:FailMessage",
      "ec2messages:GetEndpoint",
      "ec2messages:GetMessages",
      "ec2messages:SendReply",
    ]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "session_manager" {
  name   = "session-manager"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.session_manager.json
}

# What the deployment and the running stack need, and nothing wider (05-CONTEXT.md).
data "aws_iam_policy_document" "demo_access" {
  statement {
    sid       = "EcrLogin"
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }

  statement {
    sid = "EcrPull"
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:BatchGetImage",
      "ecr:GetDownloadUrlForLayer",
    ]
    resources = [for repository in aws_ecr_repository.image : repository.arn]
  }

  statement {
    sid = "DemoParameters"
    actions = [
      "ssm:GetParameter",
      "ssm:GetParameters",
      "ssm:GetParametersByPath",
    ]
    resources = [
      "arn:aws:ssm:${var.region}:${local.account_id}:parameter${local.parameter_path}",
      "arn:aws:ssm:${var.region}:${local.account_id}:parameter${local.parameter_path}/*",
    ]
  }

  statement {
    sid       = "Releases"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.deploy.arn}/releases/*"]
  }

  # apps/backend/README.md, step 6: no versions, no ACLs, nothing outside the prefix.
  statement {
    sid = "Attachments"
    actions = [
      "s3:PutObject",
      "s3:GetObject",
      "s3:DeleteObject",
      "s3:AbortMultipartUpload",
    ]
    resources = ["${aws_s3_bucket.attachments.arn}/${local.attachments_prefix}*"]

    condition {
      test     = "StringEquals"
      variable = "s3:ResourceAccount"
      values   = [local.account_id]
    }
  }

  # The one addition to step 6: the Demo reset lists the prefix to clear it (D-07).
  statement {
    sid       = "AttachmentsResetListing"
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.attachments.arn]

    condition {
      test     = "StringLike"
      variable = "s3:prefix"
      values   = ["${local.attachments_prefix}*"]
    }

    condition {
      test     = "StringEquals"
      variable = "s3:ResourceAccount"
      values   = [local.account_id]
    }
  }

  statement {
    sid       = "AttachmentsKey"
    actions   = ["kms:GenerateDataKey", "kms:Decrypt"]
    resources = [aws_kms_key.attachments.arn]
  }
}

resource "aws_iam_role_policy" "demo_access" {
  name   = "demo-access"
  role   = aws_iam_role.instance.id
  policy = data.aws_iam_policy_document.demo_access.json
}

resource "aws_iam_instance_profile" "instance" {
  name = "idambox-demo-instance"
  role = aws_iam_role.instance.name
}

resource "aws_instance" "demo" {
  ami                    = data.aws_ssm_parameter.al2023.insecure_value
  instance_type          = var.instance_type
  subnet_id              = aws_subnet.public.id
  vpc_security_group_ids = [aws_security_group.edge.id]
  iam_instance_profile   = aws_iam_instance_profile.instance.name
  user_data              = file("${path.module}/user-data.sh")
  monitoring             = false

  # Sustained CPU is throttled to the baseline instead of billed without a cap.
  credit_specification {
    cpu_credits = var.cpu_credits
  }

  # A hop limit of 2 lets the backend container reach the role for S3 attachments,
  # whose credentials come only from the AWS chain (05-CONTEXT.md, D-08). The metadata
  # guard that instance.mjs installs refuses the address to every other container.
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  root_block_device {
    volume_type = "gp3"
    volume_size = var.root_volume_size
    encrypted   = true
  }

  tags = { Name = "idambox-demo" }

  # A newer AMI must never replace the instance and its data.
  lifecycle {
    ignore_changes = [ami]
  }
}

resource "aws_eip" "demo" {
  domain   = "vpc"
  instance = aws_instance.demo.id

  tags = { Name = "idambox-demo" }

  depends_on = [aws_internet_gateway.demo]
}
