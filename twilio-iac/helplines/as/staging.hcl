locals {
  common_config_hcl = read_terragrunt_config("common.hcl")
  common_config     = local.common_config_hcl.locals.config
  config            = merge(local.common_config, local.local_config)

  local_config = {
    enable_external_recordings = true
    enable_post_survey                    = true
    enable_datadog_monitoring             = false
    custom_task_routing_filter_expression = "channelType IN ['instagram','messenger','web','whatsapp','telegram','line','voice', 'modica','external','voicemail'] OR  twilioNumber == 'messenger:131329426738030' "
    permission_config                     = "demo"

    workflow_vars = {
      # Once all workers in accounts using these workflows have waitingForSpecificTask initialized,
      # make the workflow checks unconditional and remove this migration flag.
      respect_waiting_for_specific_task = "true"
    }

    #Studio flow
    flow_vars = {
      bot_language                          = "en-US"
      widget_from                           = "Aselo"
      chat_blocked_message                  = "Sorry, you're not able to contact Aselo from this device or account"
      error_message                         = "There has been an error with your message, please try writing us again."
      ip_location_finder_url                = "https://hrm-staging.tl.techmatters.org/lambda/ipLocationFinder"
      outside_country_message               = "Thank you for reaching out to Aselo. Please note that our services are available exclusively to individuals currently residing in US. If you are located in US but are using a VPN that does not indicate a US IP address, we recommend connecting via a standard, approved internet protocol to access our support. If you are outside US, we encourage you to visit Throughline [https://silenthill.findahelpline.com/] to locate support services available in your region. We appreciate your understanding and hope you are able to find the assistance you need. Best regards, The Aselo Team"
    }

    channels = {
      chat : {
        messaging_mode       = "conversations"
        channel_type         = "chat"
        contact_identity     = ""
        templatefile         = "/app/twilio-iac/helplines/as/templates/studio-flows/messaging-blocking-lambda-location-block-sd-v2.tftpl"
        channel_flow_vars    = {
          allowed_shortcode_locations = "US,CL,ZA,IE,AR"
        }
        chatbot_unique_names = []
      },
      webchat : {
        channel_type         = "web"
        contact_identity     = ""
        templatefile         = "/app/twilio-iac/helplines/as/templates/studio-flows/messaging-blocking-lambda-location-block-sd.tftpl"
        channel_flow_vars    = {
          allowed_shortcode_locations = "US,CL,ZA,IE,AR"
        }
        chatbot_unique_names = []
      },
      facebook : {
        messaging_mode       = "conversations"
        channel_type         = "messenger"
        contact_identity     = "messenger:399736463213496"
        templatefile         = "/app/twilio-iac/helplines/templates/studio-flows/messaging-lex-v3-blocking-lambda-sd.tftpl"
        channel_flow_vars    = {}
        chatbot_unique_names = []
      },
      whatsapp : {
        messaging_mode       = "conversations"
        channel_type         = "whatsapp"
        contact_identity     = "whatsapp:+12055189944"
        templatefile         = "/app/twilio-iac/helplines/templates/studio-flows/messaging-lex-v3-blocking-lambda-sd.tftpl"
        channel_flow_vars    = {}
        chatbot_unique_names = []
      },
      line : {
        messaging_mode       = "conversations"
        channel_type         = "custom"
        contact_identity     = "line"
        templatefile         = "/app/twilio-iac/helplines/templates/studio-flows/messaging-custom-channel-lex-v3-blocking-lambda-sd.tftpl"
        channel_flow_vars    = {}
        chatbot_unique_names = []
      },
      telegram : {
        messaging_mode       = "conversations"
        channel_type         = "custom"
        contact_identity     = "telegram"
        templatefile         = "/app/twilio-iac/helplines/templates/studio-flows/messaging-custom-channel-lex-v3-blocking-lambda-sd.tftpl"
        channel_flow_vars    = {}
        chatbot_unique_names = []
      },
      instagram : {
        messaging_mode       = "conversations"
        channel_type         = "custom"
        contact_identity     = "instagram"
        templatefile         = "/app/twilio-iac/helplines/templates/studio-flows/messaging-custom-channel-lex-v3-blocking-lambda-sd.tftpl"
        channel_flow_vars    = {}
        chatbot_unique_names = []
      },
      voice : {
        channel_type     = "voice"
        contact_identity = ""
        templatefile     = "/app/twilio-iac/helplines/templates/studio-flows/voice-voicemail-sd.tftpl"
        channel_flow_vars = {
          voice_ivr_greeting_message = "Hello, you are contacting Aselo. If you would like to leave a voicemail for callback, please press any key. Otherwise, please hold for a counsellor."
          voice_ivr_language         = "en-US"
        }
        chatbot_unique_names = []
      },
      modica : {
        messaging_mode   = "conversations"
        channel_type     = "custom"
        contact_identity = "modica"
        templatefile     = "/app/twilio-iac/helplines/templates/studio-flows/messaging-custom-channel-lex-v3-blocking-lambda-sd.tftpl"
        channel_flow_vars = {}
        chatbot_unique_names = []
      },
      # Aselo Tester: the simulated third party that counselors add to a call (conference tests).
      # A simple IVR; every path plays the same recording in a loop. Attach the flow to the third
      # party number by hand, like any voice flow.
      conference_third_party : {
        channel_type     = "voice"
        contact_identity = ""
        templatefile     = "/app/twilio-iac/helplines/as/templates/studio-flows/voice-third-party-ivr.tftpl"
        channel_flow_vars = {
          menu_message       = "You have reached the Aselo test third party line. For option one, press 1. For option two, press 2."
          voice_ivr_language = "en-US"
          recording_url      = "https://<place_holder>.mp3"
        }
        chatbot_unique_names = []
      }
    }

    # HRM
    case_status_transition_rules = [
      {
        startingStatus : "inProgress",
        targetStatus : "closed",
        timeInStatusInterval : "5 minutes",
        description : "system - 'In Progress' cases are closed after 5 minutes"
      }
    ]

    get_profile_flags_for_identifier_base_url = "https://hrm-staging.tl.techmatters.org/lambda/twilio/account-scoped"

    #System Down Configuration
    system_down_templatefile = "/app/twilio-iac/helplines/templates/studio-flows/system-down.tftpl"
    enable_system_down    = true
    system_down_flow_vars    = {
      is_system_down   = "false"
      message = "We're currently experiencing technical issues, and your message may not be delivered. We're working to resolve the problem and will be back online shortly. We apologize for the inconvenience."
      voice_message = "We're currently experiencing technical issues, and your call may not reach us. We're working to resolve the problem and will be back online shortly. We apologize for the inconvenience."
      send_studio_message_function_sid= "ZH980bcf1102fd109e3d2f765bb0a78951"
      call_action = "message"
      forward_number = "+123"
      recording_url = "https://<place_holder>.mp3"

    }
  }
}
