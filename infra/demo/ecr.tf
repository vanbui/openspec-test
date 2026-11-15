# The deployables' images, tagged by git SHA (05-CONTEXT.md, D-03).

locals {
  repositories = ["idambox-backend", "idambox-csrm", "idambox-lms", "idambox-midpoint"]
}

resource "aws_ecr_repository" "image" {
  for_each = toset(local.repositories)

  name = each.value
  # A SHA tag names one build, so it can never be pushed again with other contents.
  image_tag_mutability = "IMMUTABLE"
  # Synthetic demo images: destroying the stack may take them with it.
  force_delete = true

  image_scanning_configuration {
    scan_on_push = true
  }

  encryption_configuration {
    encryption_type = "AES256"
  }
}

resource "aws_ecr_lifecycle_policy" "image" {
  for_each = aws_ecr_repository.image

  repository = each.value.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep the last ${var.images_kept} images"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = var.images_kept
      }
      action = { type = "expire" }
    }]
  })
}
