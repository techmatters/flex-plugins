locals {
  common_config_hcl = read_terragrunt_config("common.hcl")
  common_config     = local.common_config_hcl.locals.config
  config            = merge(local.common_config, local.local_config)

  local_config = {

    custom_task_routing_filter_expression = "channelType =='web' OR twilioNumber=='messenger:103647528912458'"

    #Studio flow
    flow_vars = {
      bot_language                           = "en_MW"
      widget_from                            = "Tithandizane"
      chat_blocked_message                   = "Sorry, you're not able to contact Tithandizane from this device or account"
    }

    #Channels
    channels = {
      chat : {
        channel_type         = "chat"
        messaging_mode       = "conversations"
        contact_identity     = ""
        templatefile         = "/app/twilio-iac/helplines/templates/studio-flows/messaging-blocking-conv-lambda.tftpl"
        channel_flow_vars    = {}
        chatbot_unique_names = []
      },
      facebook : {
        channel_type     = "facebook"
        contact_identity = "messenger:103647528912458"
        templatefile     = "/app/twilio-iac/helplines/mw/templates/studio-flows/mw-lex-lambda.tftpl"
        channel_flow_vars = {
        }
        chatbot_unique_names = []
      }
    }
  get_profile_flags_for_identifier_base_url = "https://hrm-staging.tl.techmatters.org/lambda/twilio/account-scoped"

    # Okta SAML app for this environment (okta-app stage). See twilio-iac/docs/okta.md
    okta_app = {
      import_existing = true
    }
  }
}