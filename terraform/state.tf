terraform {
  backend "s3" {
    bucket = "replicon-dev-terraform-remote-state-storage-s3"
    key    = "time-intelligence-web/mohan.tfstate"
    region = "us-east-1"
    dynamodb_table = "terraform-state-lock-dynamo"
  }
}