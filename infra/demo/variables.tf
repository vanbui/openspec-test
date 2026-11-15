variable "region" {
  description = "AWS region of the demo."
  type        = string
  default     = "ap-southeast-2"
}

variable "vpc_cidr" {
  description = "Address range of the demo's own VPC."
  type        = string
  default     = "10.42.0.0/16"
}

variable "public_subnet_cidr" {
  description = "Address range of its one public subnet."
  type        = string
  default     = "10.42.1.0/24"
}

variable "availability_zone" {
  description = "Zone of the public subnet and the instance. Changing it replaces the instance and its data."
  type        = string
  default     = "ap-southeast-2a"
}

variable "cpu_credits" {
  description = "T3 credit mode: standard throttles to the baseline when credits run out, unlimited bills for the extra CPU."
  type        = string
  default     = "standard"

  validation {
    condition     = contains(["standard", "unlimited"], var.cpu_credits)
    error_message = "cpu_credits is standard or unlimited."
  }
}

variable "instance_type" {
  description = "Instance type. t3.large (8 GiB) follows the measured local stack; see 04-CONTEXT.md, D-04."
  type        = string
  default     = "t3.large"
}

variable "root_volume_size" {
  description = "Size in GiB of the root volume, which holds Docker's images and volumes."
  type        = number
  default     = 40
}

variable "stop_schedule" {
  description = "When the instance stops itself, as an EventBridge Scheduler expression in stop_time_zone."
  type        = string
  default     = "cron(0 19 * * ? *)"
}

variable "stop_time_zone" {
  description = "Time zone of stop_schedule."
  type        = string
  default     = "Australia/Sydney"
}

variable "monthly_budget_usd" {
  description = "Monthly spend for the whole account, in US dollars, above which the budget alerts."
  type        = number
  default     = 100
}

variable "budget_alert_emails" {
  description = "Who receives the budget alerts. Set in the git-ignored terraform.tfvars."
  type        = list(string)

  validation {
    condition     = length(var.budget_alert_emails) > 0 && alltrue([for email in var.budget_alert_emails : can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", email))])
    error_message = "budget_alert_emails needs at least one email address."
  }
}

variable "activate_cost_allocation_tag" {
  description = "Activate the Project tag for cost allocation. Leave false on the first apply: AWS must see the tag first (up to 24 hours)."
  type        = bool
  default     = false
}

variable "images_kept" {
  description = "How many images each ECR repository keeps; older ones expire."
  type        = number
  default     = 10
}
