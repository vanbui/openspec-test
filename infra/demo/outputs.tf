locals {
  demo_domain = "demo.bproton.com"
  hostnames   = ["csrm", "lms", "auth", "api", "midpoint", "mail"]
}

output "instance_id" {
  description = "The demo instance."
  value       = aws_instance.demo.id
}

output "elastic_ip" {
  description = "The demo's public address, for the A records."
  value       = aws_eip.demo.public_ip
}

output "dns_records" {
  description = "The A records to add at Squarespace for bproton.com (README, \"DNS records\")."
  value       = { for name in local.hostnames : "${name}.demo" => aws_eip.demo.public_ip }
}

output "session_command" {
  description = "Opens a shell on the instance through Session Manager."
  value       = "aws ssm start-session --region ${var.region} --target ${aws_instance.demo.id}"
}

output "registry" {
  description = "The ECR registry the demo images are pushed to."
  value       = local.demo_config.IDAMBOX_REGISTRY
}

output "attachments_bucket" {
  description = "The private, KMS-encrypted attachments bucket."
  value       = aws_s3_bucket.attachments.bucket
}

output "deploy_bucket" {
  description = "Where deploy uploads each release's files."
  value       = aws_s3_bucket.deploy.bucket
}
