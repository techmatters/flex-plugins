locals {
  common_config_hcl = read_terragrunt_config("common.hcl")
  common_config     = local.common_config_hcl.locals.config
  config            = merge(local.common_config, local.local_config)


  local_config = {

    custom_task_routing_filter_expression = "channelType IN []"


    flow_vars = {}
    

    channels = {}
    get_profile_flags_for_identifier_base_url = "https://hrm-staging.tl.techmatters.org/lambda/twilio/account-scoped"

    okta_app = {
      import_existing         = true
      label                   = "STG_MissingChildrenEurope (EUMC)"
      include_helpline_group  = false
      optional_attribute_sets = ["labels"]
    }
  }
}