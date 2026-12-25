/**
 * This file overrides the config output by `common.hcl` that are specific to the staging environment.
 **/

locals {
  common_config_hcl = read_terragrunt_config("common.hcl")
  common_config     = local.common_config_hcl.locals.config
  config            = merge(local.common_config, local.local_config)

  local_config = {
    enable_datadog_monitoring = false
    //Serverless -- to allow enabling the operating hours check on this staging account.
    ui_editable = true
    #System Down Configuration

    okta_app = {
      import_existing         = true
      optional_attribute_sets = ["labels"]
      tech_matters_groups     = ["Tech Matters - Staff", "Tech Matters - Test Accounts", "UI Test Workers", "Hora Segura - no MFA (CLHS)"]
    }
  }

}