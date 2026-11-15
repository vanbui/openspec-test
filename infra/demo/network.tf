# The demo's own VPC: one public subnet, no NAT gateway, and nothing shared with
# existing workloads.

resource "aws_vpc" "demo" {
  cidr_block           = var.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = { Name = "idambox-demo" }
}

resource "aws_internet_gateway" "demo" {
  vpc_id = aws_vpc.demo.id

  tags = { Name = "idambox-demo" }
}

resource "aws_subnet" "public" {
  # Pinned: a zone read from a list could change and replace the instance with its data.
  availability_zone = var.availability_zone
  vpc_id            = aws_vpc.demo.id
  cidr_block        = var.public_subnet_cidr

  # The Elastic IP is the instance's only public address.
  map_public_ip_on_launch = false

  tags = { Name = "idambox-demo-public" }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.demo.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.demo.id
  }

  tags = { Name = "idambox-demo-public" }
}

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}

# The VPC's default security group allows nothing, so nothing can use it by accident.
resource "aws_default_security_group" "demo" {
  vpc_id = aws_vpc.demo.id
}

# Only 80 and 443 are open (INFRA-02). 80 serves Let's Encrypt's HTTP challenge and
# Caddy's redirect to https. There is no SSH: access is through SSM Session Manager.
resource "aws_security_group" "edge" {
  name        = "idambox-demo-edge"
  description = "HTTP and HTTPS to the demo edge"
  vpc_id      = aws_vpc.demo.id

  tags = { Name = "idambox-demo-edge" }
}

resource "aws_vpc_security_group_ingress_rule" "http" {
  security_group_id = aws_security_group.edge.id
  description       = "HTTP, for the ACME challenge and the redirect"
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_vpc_security_group_ingress_rule" "https" {
  security_group_id = aws_security_group.edge.id
  description       = "HTTPS"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
  cidr_ipv4         = "0.0.0.0/0"
}

# ECR, SSM, Let's Encrypt and the AI provider are all reached outbound.
resource "aws_vpc_security_group_egress_rule" "all" {
  security_group_id = aws_security_group.edge.id
  description       = "All outbound"
  ip_protocol       = "-1"
  cidr_ipv4         = "0.0.0.0/0"
}
