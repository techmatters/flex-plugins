locals {
  defaults_config_hcl = read_terragrunt_config(find_in_parent_folders("defaults.hcl"))
  defaults_config     = local.defaults_config_hcl.locals
  config              = merge(local.defaults_config, local.local_config)



  local_config = {
    helpline           = "Mental Health Innovations"
    task_language      = "en-GB"
    enable_post_survey = true
    permission_config  = "ukmh"
    helpline_region    = "eu-west-1"


    workflows = {
      master : {
        friendly_name = "Master Workflow"
        templatefile = "/app/twilio-iac/helplines/ukmh/templates/workflows/master.tftpl"
      },
      queue_transfers : {
        friendly_name = "Queue Transfers Workflow"
        templatefile  = "/app/twilio-iac/helplines/templates/workflows/queue-transfers.tftpl"
      },
      survey : {
        friendly_name = "Survey Workflow"
        templatefile  = "/app/twilio-iac/helplines/templates/workflows/lex.tftpl"
      }
    }

    task_queues = {
      supporter : {
        "target_workers" = "(roles HAS 'agent')",
        "friendly_name"  = "The Mix"
      },
      coordinator : {
        "target_workers" = "(roles HAS 'supervisor')",
        "friendly_name"  = "The Mix - Supervisor"
      },
      everyone : {
        "target_workers" = "1==1",
        "friendly_name"  = "Everyone"
      },
      survey : {
        "target_workers" = "1==0",
        "friendly_name"  = "Survey"
      },
      e2e_test : {
        "target_workers" = "email=='aselo-alerts+production@techmatters.org'",
        "friendly_name"  = "E2E Test Queue"
      }
    }

    lex_v2_bot_languages = {
      en_GB : ["post_survey"]
    }

    # Okta: helpline-level, shared by staging and production apps (okta-org stage). See twilio-iac/docs/okta.md
    okta = {
      group_name = "Mental Health Innovations (UK)"
      group_rule = {
        name       = "Mental Health Innovations"
        # The line break matches the rule as it is stored in Okta
        expression = "String.stringContains(user.email,\"@mhiuk.org\") OR String.stringContains(user.email,\"@giveusashout.org\") OR \nString.stringContains(user.organization,\"Mental Health Innovations\")"
      }
      import_existing = true
    }
  }
}