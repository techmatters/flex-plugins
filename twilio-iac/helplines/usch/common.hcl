/**
 * Basic Helpline configuration -- copy these files to begin setting up a new helpline
 * Replace <helpline name> for the actual name of the helpline
 **/
locals {
  defaults_config_hcl = read_terragrunt_config(find_in_parent_folders("defaults.hcl"))
  defaults_config     = local.defaults_config_hcl.locals
  config              = merge(local.defaults_config, local.local_config)


  local_config = {
    helpline                   = "Childhelp"
    task_language              = "en-US"
    enable_post_survey         = true
    enable_external_recordings = true
    permission_config          = "usch"
    # TaskRouter events go to the account-scoped lambda (needed for the voice post-call survey trigger)
    enable_lambda_event_callback_url = true

    channel_attributes = {
      webchat                            = "/app/twilio-iac/helplines/usch/templates/channel-attributes/webchat.tftpl",
      chat-conversations                 = "/app/twilio-iac/helplines/usch/templates/channel-attributes/chat-conversations.tftpl",
      voice                              = "/app/twilio-iac/helplines/usch/templates/channel-attributes/voice.tftpl",
      sms_courage_first-conversations    = "/app/twilio-iac/helplines/usch/templates/channel-attributes/sms_courage_first-conversations.tftpl",
      sms_childhelp-conversations        = "/app/twilio-iac/helplines/usch/templates/channel-attributes/sms_childhelp-conversations.tftpl",
      sms_childhelp_backup-conversations = "/app/twilio-iac/helplines/usch/templates/channel-attributes/sms_childhelp-conversations.tftpl",
      default                            = "/app/twilio-iac/helplines/templates/channel-attributes/default.tftpl",
      default-conversations              = "/app/twilio-iac/helplines/templates/channel-attributes/default-conversations.tftpl"
    }
    workflows = {
      master : {
        friendly_name            = "Master Workflow"
        templatefile             = "/app/twilio-iac/helplines/usch/templates/workflows/master.tftpl"
        task_reservation_timeout = 30
      },
      //NOTE: MAKE SURE TO ADD THIS IF THE ACCOUNT USES A CONVERSATION CHANNEL
      queue_transfers : {
        friendly_name = "Queue Transfers Workflow"
        templatefile  = "/app/twilio-iac/helplines/templates/workflows/queue-transfers.tftpl"
      },
      survey : {
        friendly_name = "Survey Workflow"
        templatefile  = "/app/twilio-iac/helplines/templates/workflows/survey.tftpl"
      }
    }
    task_queues = {
      master : {
        "target_workers" = "routing.skills HAS 'ChildHelp'",
        "friendly_name"  = "ChildHelp"
      },
      childhelp_spanish : {
        "target_workers" = "routing.skills HAS 'ChildHelp'",
        "friendly_name"  = "ChildHelp Spanish"
      },
      courage_first : {
        "target_workers" = "routing.skills HAS 'CourageFirst'",
        "friendly_name"  = "Courage First"
      },
      survey : {
        "target_workers" = "1==0",
        "friendly_name"  = "Survey"
      },
      e2e_test : {
        "target_workers" = "email=='aselo-alerts+production@techmatters.org'",
        "friendly_name"  = "E2E Test Queue"
      },
      advocate_line : {
        "target_workers" = "routing.skills HAS 'Advocate'",
        "friendly_name"  = "Advocate Line"
      },
      authorities : {
        "target_workers" = "routing.skills HAS 'Authorities'",
        "friendly_name"  = "Authorities"
      }
    }

    activities = {
      meal_break : {
        friendly_name = "Meal Break"
        available     = false
      },
      documentation : {
        friendly_name = "Documentation"
        available     = false
      },
      supervision : {
        friendly_name = "Supervision"
        available     = false
      },
      refused : {
        friendly_name = "Refused"
        available     = false
      },
      meeting : {
        friendly_name = "Meeting"
        available     = false
      },
      break : {
        friendly_name = "Break"
        available     = false
      },
      training : {
        friendly_name = "Training"
        available     = false
      }
    }

    lex_v2_bot_languages = {
      en_USCH : ["pre_survey", "post_survey"]
      es_USCH : ["pre_survey", "post_survey"]
      //ch : ["post_survey"],
      //cf : ["post_survey"]

    }
    # Voice post-call surveys: the caller is sent here after the counselor leaves the call
    # (postStudioFlows in configs/service-configuration/<environment>.json)
    studio_flows = {
      post_call_survey_en : {
        templatefile = "/app/twilio-iac/helplines/usch/templates/studio-flows/post-call-survey.tftpl"
        flow_vars = {
          say_language                            = "en-US"
          say_voice                               = "Polly.Joanna"
          play_message_voice_post_survey_intro    = "Thank you for calling. Please stay on the line for a short, anonymous, optional survey. You can hang up at any time."
          gather_input_voice_experience_rating    = "How would you rate your experience? Select 1 for excellent, 2 for good, 3 for fair, and 4 for poor."
          gather_input_voice_feel_supported       = "I felt supported and respected by the person who helped me. Select 1 for yes and 2 for no."
          gather_input_voice_better_prepared      = "I feel better prepared to deal with my situation after this conversation. Select 1 for yes and 2 for no."
          play_message_voice_post_survey_complete = "Thank you for contacting the hotline. Feel free to reach out again if you need additional support."
        }
      },
      post_call_survey_es : {
        templatefile = "/app/twilio-iac/helplines/usch/templates/studio-flows/post-call-survey.tftpl"
        flow_vars = {
          say_language                            = "es-US"
          say_voice                               = "Polly.Lupe"
          play_message_voice_post_survey_intro    = "Gracias por llamar. Por favor permanece en la línea para responder una breve encuesta anónima y opcional. Puedes colgar en cualquier momento."
          gather_input_voice_experience_rating    = "¿Cómo calificarías tu experiencia? Marca 1 para excelente, 2 para buena, 3 para regular y 4 para mala."
          gather_input_voice_feel_supported       = "Sentí apoyo y respeto por parte de la persona que me atendió. Marca 1 para sí y 2 para no."
          gather_input_voice_better_prepared      = "Me siento con más herramientas para enfrentar mi situación después de esta conversación. Marca 1 para sí y 2 para no."
          play_message_voice_post_survey_complete = "Gracias por comunicarte con la línea de ayuda. No dudes en volver a llamarnos si necesitas más apoyo."
        }
      }
    }

    s3_lifecycle_rules = {
      transcripts_expiry : {
        id                 = "Transcripts Data Expiration Rule"
        expiration_in_days = 60
        prefix             = "transcripts/"
      },
      voice_recordings_expiry : {
        id                 = "Voice Recordings Data Expiration Rule"
        expiration_in_days = 1
        prefix             = "voice-recordings/"
      }
    }

    hrm_transcript_retention_days_override = 60
    hrm_index_transcripts_for_search       = false

    # Okta: helpline-level, shared by staging and production apps (okta-org stage). See twilio-iac/docs/okta.md
    okta = {
      group_name      = "ChildHelp (USCH)"
      app_name        = "ChildHelp"
      import_existing = true
    }
  }
}
