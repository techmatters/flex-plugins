/**
 * This file overrides the config output by `common.hcl` that are specific to the production environment.
 **/

locals {
  common_config_hcl = read_terragrunt_config("common.hcl")
  common_config     = local.common_config_hcl.locals.config
  config            = merge(local.common_config, local.local_config)

  local_config = {
    custom_task_routing_filter_expression = ""
    enable_datadog_monitoring             = true
    flow_vars = {
      usch_functions_serverless_service_id      = "ZS7ee8b822119953064bc0a47decd20176"
      usch_functions_serverless_environement_id = "ZE763b2058992f785cb2127cc3dca85c05"
      is_skilled_worker_available_function_sid  = "ZH714d91b1f853f0c2404dcbff37c7cb70"
      workspace_sid                             = "WSf1cdfe1d3b5c84379ef10c7064234bd7"
      serverless_usch_functions_url             = "https://usch-functions-7406.twil.io"
      #Common - Webchat
      webchat_blocked_client_message = "We are unable to take your contact at this time. If this is an emergency please contact 911 or 988."
      #Child Help -  Webchat
      childhelp_webchat_other_language_message = "Currently, our chat platform only works in English. For assistance in other languages, please call our hotline at 1-800-422-4453."
      childhelp_webchat_welcome_message        = "Thank you for reaching out to our hotline! We will be with you shortly.\nPlease note: A false report is a crime governed by federal and state laws, involving a person who, with intent to deceive, knowingly makes a false statement to a mandated reporter or law enforcement official that results in unwarranted government action. Childhelp's National Child Abuse Hotline is comprised of mandated reporters who will refer malicious or false reports to law enforcement for prosecution.  If this is a life-threatening emergency please contact 911."
      # Courage First -  Webchat
      courage_first_webchat_other_language_message = "Currently, our chat platform only works in English. For assistance in other languages, please call our hotline at 1-888-279-1026."
      courage_first_webchat_welcome_message        = "Please go to the following link for the full terms of service: Terms of Service - The Courage First Athlete Helpline https://www.athletehelpline.org/terms/ We will be with you shortly.\nPlease note: A false report is a crime governed by federal and state laws, involving a person who, with intent to deceive, knowingly makes a false statement to a mandated reporter or law enforcement official that results in unwarranted government action. The Courage First Athlete Helpline is comprised of mandated reporters who will refer malicious or false reports to law enforcement for prosecution.  If this is a life-threatening emergency please contact 911."
      # Webchat (chat channel, webchat-no-lex-conv-sd.tftpl): pre-engagement preferredLanguage + advocateService
      send_message_webchat_blocked_client           = "We are unable to take your contact at this time. If this is an emergency please contact 911 or 988."
      send_message_childhelp_webchat_other_language = "Currently, our chat platform only works in English and Spanish. For assistance in other languages, please call our hotline at 1-800-422-4453."
      send_message_webchat_en_advocate_prequeue     = "Please note: A false report is a crime governed by federal and state laws, involving a person who, with intent to deceive, knowingly makes a false statement to a mandated reporter or law enforcement official that results in unwarranted government action. Childhelp's National Child Abuse Hotline is comprised of mandated reporters who will refer malicious or false reports to law enforcement for prosecution."
      send_message_webchat_es_childhelp_prequeue    = "¡Gracias por contactar a nuestra línea de ayuda!\nEn un momento estaremos contigo.\nPor favor, ten en cuenta: Un reporte falso es un delito regulado por leyes federales y estatales, que involucra a una persona que, con la intención de engañar, hace conscientemente una declaración falsa a un reportero obligatorio o a un oficial de la ley que resulta en una acción gubernamental injustificada. La Línea Nacional de Ayuda para el Abuso Infantil de Childhelp está compuesta por informantes obligados que remitirán informes maliciosos o falsos a las autoridades para su procesamiento."
      send_wait_webchat_es_childhelp_wait_or_leave  = "Al momento no hay consejeros que hablen español disponibles. Puedes esperar al próximo consejero bilingüe o puedes llamar a nuestra línea directa al 1-800-422-4453. \n¿Deseas esperar? Responde con Sí o No."
      send_message_please_call                      = "Al momento no hay consejeros que hablen español disponibles. Por favor, llama a nuestra línea directa al 1-800-422-4453 para obtener ayuda."
      send_message_en_couragefirst_other_language   = "Currently, our chat platform only works in English. For assistance in other languages, please call our hotline at 1-888-279-1026."

      #Common - SMS
      sms_blocked_client_message = "We are unable to take your contact at this time. If this is an emergency please contact 911 or 988."
      # Courage First -  SMS
      courage_first_sms_welcome_message  = "Thank you for texting the Courage First Athlete Helpline. You'll be connected to a live counselor by SMS. We'll message only to support your conversation (no marketing). Message frequency may vary. Msg&Data rates may apply. Reply STOP to end, HELP for help. Privacy: https://www.athletehelpline.org/terms/. By continuing, you agree to our terms of service."
      courage_first_sms_failure_message  = "We are sorry, we had a technical issue. Please trying texting again or call 1-888-279-1026"
      courage_first_sms_prequeue_message = "Para hablar con un consejero en Español, llame al 800-422-4453. Please note: A false report is a crime governed by federal and state laws, involving a person who, with intent to deceive, knowingly makes a false statement to a mandated reporter or law enforcement official that results in unwarranted government action.  Courage First Athlete Helpline is comprised of mandated reporters who will refer malicious or false reports to law enforcement for prosecution."
      # ChildHelp -  SMS
      childhelp_sms_language_message             = "Thank you for texting the National Child Abuse Hotline. You'll be connected to a live counselor by SMS. We'll message only to support your conversation (no marketing). Message frequency may vary. Msg&Data rates may apply. Reply STOP to end, HELP for help. Privacy: childhelphotline.org/terms-of-service .  For English, press 1. For Spanish, press 2. For any other language, please press 3."
      childhelp_sms_eng_language_message         = "By continuing, you agree to our terms of service. If you cannot access the terms of service, you can also access help by calling the hotline at 800-422-4453."
      childhelp_sms_other_message                = "Currently, our text messaging platform only works in English. For assistance in other languages, please call our hotline at 1-800-422-4453."
      childhelp_sms_prequeue_message             = "Please note: A false report is a crime governed by federal and state laws, involving a person who, with intent to deceive, knowingly makes a false statement to a mandated reporter or law enforcement official that results in unwarranted government action. Childhelp's National Child Abuse Hotline is comprised of mandated reporters who will refer malicious or false reports to law enforcement for prosecution."
      childhelp_sms_no_response_language_message = "We haven't heard back from you. This conversation will now time out due to inactivity. If you still need support, please reach out again. Crisis counselors are available 24/7. "
      childhelp_sms_failure_message              = "We are sorry, we had a technical issue. Please trying texting again or call 1-800-422-4453"
      send_wait_sms_en_service_options                  = "If you have questions about resources or making a report please press 1. If you would like to speak to a crisis counselor, please press 2."
      send_message_en_closing_conversation              = "We haven't heard back from you. This conversation will now time out due to inactivity. If you still need support, please reach out again. Crisis counselors are available 24/7. "
      send_message_en_blocked                           = "We are unable to take your contact at this time. If this is an emergency please contact 911 or 988."
      send_message_other_language                       = "Currently, our text messaging platform only works in English and Spanish. For assistance in other languages, please call our hotline at 1-800-422-4453."
      send_message_es_no_counselors                     = "Al momento no hay consejeros que hablen español disponibles. Por favor, llama a nuestra línea directa al 1-800-422-4453 para obtener ayuda."
      send_message_sms_en_childhelp_prequeue_failed_bot = "Please note: A false report is a crime governed by federal and state laws, involving a person who, with intent to deceive, knowingly makes a false statement to a mandated reporter or law enforcement official that results in unwarranted government action. Childhelp's National Child Abuse Hotline is comprised of mandated reporters who will refer malicious or false reports to law enforcement for prosecution."
      send_wait_sms_es_childhelp_wait_for_counselor     = "Al momento no hay consejeros que hablen español disponibles. Puedes esperar al próximo consejero bilingüe o puedes llamar a nuestra línea directa al 1-800-422-4453. \n¿Deseas esperar?\n1- Sí\n2- No"
      send_message_es_please_call                       = "Al momento no hay consejeros que hablen español disponibles. Por favor, llama a nuestra línea directa al 1-800-422-4453 para obtener ayuda."
      send_message_sms_es_childhelp_no_response         = "No hemos recibido tu respuesta. Esta conversación se terminará ahora por inactividad. Si todavía necesitas ayuda, por favor vuelve a comunicarte. Los consejeros de crisis están disponibles las 24 horas, los 7 días de la semana. "
      send_message_en_failure                           = "We are sorry, we are experiencing a technical issue. Please try texting again or call 1-800-422-4453. If this is an emergency please contact 911 or 988."
      send_message_sms_en_childhelp_prequeue            = "Please note: A false report is a crime governed by federal and state laws, involving a person who, with intent to deceive, knowingly makes a false statement to a mandated reporter or law enforcement official that results in unwarranted government action. Childhelp's National Child Abuse Hotline is comprised of mandated reporters who will refer malicious or false reports to law enforcement for prosecution."
      send_message_sms_en_advocate_prequeue             = "Please note: A false report is a crime governed by federal and state laws, involving a person who, with intent to deceive, knowingly makes a false statement to a mandated reporter or law enforcement official that results in unwarranted government action. Childhelp's National Child Abuse Hotline is comprised of mandated reporters who will refer malicious or false reports to law enforcement for prosecution."
      send_message_sms_es_childhelp_prequeue            = "Por favor, ten en cuenta: Un reporte falso es un delito regulado por leyes federales y estatales, que involucra a una persona que, con la intención de engañar, hace conscientemente una declaración falsa a un reportero obligatorio o a un oficial de la ley que resulta en una acción gubernamental injustificada. La Línea Nacional de Ayuda para el Abuso Infantil de Childhelp está compuesta por informantes obligados que remitirán informes maliciosos o falsos a las autoridades para su procesamiento."

      #Common - Voice
      # Courage First -  Voice
      recordings_url = "https://recordings-production.tl.techmatters.org/usch"
      # ChildHelp -  Voice: every message plays its recording from recordings_url

    }
    //Serverless -- to allow enabling the operating hours check on this staging account.
    ui_editable = false
    #Channels
    channels = {
      webchat : {
        channel_type     = "web"
        contact_identity = ""
        templatefile     = "/app/twilio-iac/helplines/usch/templates/studio-flows/webchat-no-lex-sd.tftpl"
        channel_flow_vars = {
          courage_first_url = "https://www.athletehelpline.org"
          childhelp_url     = "https://www.childhelp"
        }
        chatbot_unique_names   = []
        enable_datadog_monitor = false
        custom_monitor = {
          query = "sum(last_24h):sum:<metric>{*}.as_count() == 0"
          custom_schedule = {
            rrule    = "FREQ=DAILY;INTERVAL=1;BYHOUR=6;BYMINUTE=0"
            timezone = "America/Phoenix"
          }
        }
      },
      chat : {
        messaging_mode   = "conversations"
        channel_type     = "chat"
        contact_identity = ""
        templatefile     = "/app/twilio-iac/helplines/usch/templates/studio-flows/webchat-no-lex-conv-sd.tftpl"
        channel_flow_vars = {
          courage_first_url = "https://www.athletehelpline.org"
          childhelp_url     = "https://www.childhelp"
        }
        chatbot_unique_names = []
        enable_datadog_monitor = true
        custom_monitor = {
          query = "sum(last_24h):sum:<metric>{*}.as_count() == 0"
          custom_schedule = {
            rrule    = "FREQ=DAILY;INTERVAL=1;BYHOUR=6;BYMINUTE=0"
            timezone = "America/Phoenix"
          }
        }
      },
      voice_childhelp : {
        channel_type     = "voice"
        contact_identity = ""
        templatefile     = "/app/twilio-iac/helplines/usch/templates/studio-flows/voice-childhelp-sd.tftpl"
        channel_flow_vars = {
        }
        chatbot_unique_names   = []
        enable_datadog_monitor = true
        custom_monitor = {
          query = "sum(last_24h):sum:<metric>{*}.as_count() == 0"
          custom_schedule = {
            rrule    = "FREQ=DAILY;INTERVAL=1;BYHOUR=6;BYMINUTE=0"
            timezone = "America/Phoenix"
          }
        }
      },
      voice_courage_first : {
        channel_type     = "voice"
        contact_identity = ""
        templatefile     = "/app/twilio-iac/helplines/usch/templates/studio-flows/voice-courage-first-op-hours-sd.tftpl"
        channel_flow_vars = {
        }
        chatbot_unique_names   = []
        enable_datadog_monitor = true
        custom_monitor = {
          query = "sum(last_4d):sum:<metric>{*}.as_count() == 0"
          custom_schedule = {
            rrule    = "FREQ=DAILY;INTERVAL=1;BYHOUR=6;BYMINUTE=0"
            timezone = "America/Phoenix"
          }
        }
      },
      sms_childhelp_backup : {
        messaging_mode   = "conversations"
        channel_type     = "sms"
        contact_identity = "+18557172986"
        templatefile     = "/app/twilio-iac/helplines/usch/templates/studio-flows/sms-childhelp-lex-sd.tftpl"
        channel_flow_vars = {

        }
        chatbot_unique_names = []
      },
      sms_childhelp : {
        messaging_mode   = "conversations"
        channel_type     = "sms"
        contact_identity = "+18004224453"
        templatefile     = "/app/twilio-iac/helplines/usch/templates/studio-flows/sms-childhelp-lex-sd.tftpl"
        channel_flow_vars = {

        }
        chatbot_unique_names   = []
        enable_datadog_monitor = true
        custom_monitor = {
          query = "sum(last_24h):sum:<metric>{*}.as_count() == 0"
          custom_schedule = {
            rrule    = "FREQ=DAILY;INTERVAL=1;BYHOUR=6;BYMINUTE=0"
            timezone = "America/Phoenix"
          }
        }
      },
      sms_courage_first : {
        messaging_mode   = "conversations"
        channel_type     = "sms"
        contact_identity = "+18882791026"
        templatefile     = "/app/twilio-iac/helplines/usch/templates/studio-flows/sms-courage-first-lex-sd.tftpl"
        channel_flow_vars = {
        }
        chatbot_unique_names   = []
        enable_datadog_monitor = true
        custom_monitor = {
          query = "sum(last_1w):sum:<metric>{*}.as_count() == 0"
          custom_schedule = {
            rrule    = "FREQ=DAILY;INTERVAL=1;BYHOUR=6;BYMINUTE=0"
            timezone = "America/Phoenix"
          }
        }
      }
    }
    get_profile_flags_for_identifier_base_url = "https://hrm-production.tl.techmatters.org/lambda/twilio/account-scoped"
    #System Down Configuration
    system_down_templatefile = "/app/twilio-iac/helplines/templates/studio-flows/system-down.tftpl"
    enable_system_down       = true
    system_down_flow_vars = {
      is_system_down                   = "false"
      message                          = "We're currently experiencing technical issues, and your message might not be received. If this is an emergency please contact 911 or 988. We're working to resolve the problem and will be back online shortly. We apologize for the inconvenience."
      voice_message                    = "We're currently experiencing technical issues, and your call might not be received. If this is an emergency please contact 911 or 988. We're working to resolve the problem and will be back online shortly. We apologize for the inconvenience."
      send_studio_message_function_sid = "ZHa3ce185eda1075d9c728ee7832baa8ef"
      call_action                      = "message"
      forward_number                   = "+123"
      recording_url                    = "https://<place_holder>.mp3"
    }

    # Okta SAML app for this environment (okta-app stage). See twilio-iac/docs/okta.md
    okta_app = {
      import_existing         = true
      optional_attribute_sets = ["labels", "team"]
    }
  }
}
