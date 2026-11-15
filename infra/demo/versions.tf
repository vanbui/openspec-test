terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # Partial configuration: bucket, key and region come from the git-ignored
  # backend.hcl (see backend.hcl.example). use_lockfile locks the state in S3 itself.
  backend "s3" {
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = var.region

  # Every resource carries these, so demo spend can be told apart (COST-04).
  default_tags {
    tags = {
      Project     = "idambox"
      Environment = "demo"
      ManagedBy   = "terraform"
    }
  }
}
