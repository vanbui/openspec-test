# The instance stops itself every night at 7pm Sydney time (COST-02).

data "aws_iam_policy_document" "scheduler_assume" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["scheduler.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }
  }
}

data "aws_caller_identity" "current" {}

resource "aws_iam_role" "nightly_stop" {
  name               = "idambox-demo-nightly-stop"
  assume_role_policy = data.aws_iam_policy_document.scheduler_assume.json
}

# It may stop this one instance and nothing else.
data "aws_iam_policy_document" "nightly_stop" {
  statement {
    actions   = ["ec2:StopInstances"]
    resources = [aws_instance.demo.arn]
  }
}

resource "aws_iam_role_policy" "nightly_stop" {
  name   = "stop-demo-instance"
  role   = aws_iam_role.nightly_stop.id
  policy = data.aws_iam_policy_document.nightly_stop.json
}

resource "aws_scheduler_schedule" "nightly_stop" {
  name                         = "idambox-demo-nightly-stop"
  description                  = "Stops the IdamBox demo instance every evening"
  schedule_expression          = var.stop_schedule
  schedule_expression_timezone = var.stop_time_zone

  flexible_time_window {
    mode = "OFF"
  }

  target {
    arn      = "arn:aws:scheduler:::aws-sdk:ec2:stopInstances"
    role_arn = aws_iam_role.nightly_stop.arn
    input    = jsonencode({ InstanceIds = [aws_instance.demo.id] })

    retry_policy {
      maximum_retry_attempts = 3
    }
  }
}
