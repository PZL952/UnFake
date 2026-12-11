
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ct_logs": {
                  Row: {
                    "bytes_total": number,"created_at": string,"enabled": boolean,"entries_total": number,"id": string,"last_entry_at": string | null,"last_error": string | null,"last_run_at": string | null,"lease_owner": string | null,"lease_until": string | null,"name": string,"next_index": number | null,"skipped_total": number,"tree_size": number | null,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bytes_total"?: number,"created_at"?: string,"enabled"?: boolean,"entries_total"?: number,"id": string,"last_entry_at"?: string | null,"last_error"?: string | null,"last_run_at"?: string | null,"lease_owner"?: string | null,"lease_until"?: string | null,"name": string,"next_index"?: number | null,"skipped_total"?: number,"tree_size"?: number | null,"url": string
                  }
                  Update: {
                    "bytes_total"?: number,"created_at"?: string,"enabled"?: boolean,"entries_total"?: number,"id"?: string,"last_entry_at"?: string | null,"last_error"?: string | null,"last_run_at"?: string | null,"lease_owner"?: string | null,"lease_until"?: string | null,"name"?: string,"next_index"?: number | null,"skipped_total"?: number,"tree_size"?: number | null,"url"?: string
                  }
                  Relationships: []
                },
            "ct_log_daily": {
                  Row: {
                    "bytes": number,"cpu_ms": number,"day": string,"entries": number,"errors": number,"log_id": string,"matches": number,"skipped": number,"tiles": number
                  }
                  ComputedFields: never
                  Insert: {
                    "bytes"?: number,"cpu_ms"?: number,"day": string,"entries"?: number,"errors"?: number,"log_id": string,"matches"?: number,"skipped"?: number,"tiles"?: number
                  }
                  Update: {
                    "bytes"?: number,"cpu_ms"?: number,"day"?: string,"entries"?: number,"errors"?: number,"log_id"?: string,"matches"?: number,"skipped"?: number,"tiles"?: number
                  }
                  Relationships: []
                },
            "ct_matches": {
                  Row: {
                    "brand_id": string,"entry_at": string | null,"entry_index": number | null,"first_log_id": string,"first_seen_at": string,"forwarded_at": string | null,"hostname": string,"id": string,"last_seen_at": string,"logs": string[],"match_kind": string,"org_id": string,"registrable_domain": string,"scan_id": string | null,"sightings": number,"status": string,"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"entry_at"?: string | null,"entry_index"?: number | null,"first_log_id": string,"first_seen_at"?: string,"forwarded_at"?: string | null,"hostname": string,"id"?: string,"last_seen_at"?: string,"logs"?: string[],"match_kind": string,"org_id": string,"registrable_domain": string,"scan_id"?: string | null,"sightings"?: number,"status"?: string,"token": string
                  }
                  Update: {
                    "brand_id"?: string,"entry_at"?: string | null,"entry_index"?: number | null,"first_log_id"?: string,"first_seen_at"?: string,"forwarded_at"?: string | null,"hostname"?: string,"id"?: string,"last_seen_at"?: string,"logs"?: string[],"match_kind"?: string,"org_id"?: string,"registrable_domain"?: string,"scan_id"?: string | null,"sightings"?: number,"status"?: string,"token"?: string
                  }
                  Relationships: []
                },
            "authorizations": {
                  Row: {
                    "brand_id": string,"created_at": string,"document_path": string | null,"id": string,"ip_rights": string | null,"org_id": string,"recorded_by": string | null,"revoked_at": string | null,"scope": string,"signatory_name": string,"signatory_role": string | null,"valid_from": string,"valid_until": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"created_at"?: string,"document_path"?: string | null,"id"?: string,"ip_rights"?: string | null,"org_id": string,"recorded_by"?: string | null,"revoked_at"?: string | null,"scope": string,"signatory_name": string,"signatory_role"?: string | null,"valid_from": string,"valid_until"?: string | null
                  }
                  Update: {
                    "brand_id"?: string,"created_at"?: string,"document_path"?: string | null,"id"?: string,"ip_rights"?: string | null,"org_id"?: string,"recorded_by"?: string | null,"revoked_at"?: string | null,"scope"?: string,"signatory_name"?: string,"signatory_role"?: string | null,"valid_from"?: string,"valid_until"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "authorizations_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "authorizations_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "portal_brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "authorizations_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "authorizations_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"brands": {
                  Row: {
                    "aliases": (string)[],"authorized_domains": (string)[],"category_terms": (string)[],"countries": (string)[],"created_at": string,"domain_tokens": (string)[],"id": string,"keywords": (string)[],"max_ai_calls_per_run": number,"max_paid_requests_per_run": number,"market_query": string | null,"market_sweep": boolean,"market_sweep_at": string | null,"max_usd_per_run": number,"monitoring_enabled": boolean,"monitoring_interval_hours": number,"name": string,"next_scan_at": string | null,"official_domains": (string)[],"org_id": string,"products": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aliases"?: (string)[],"authorized_domains"?: (string)[],"category_terms"?: (string)[],"countries"?: (string)[],"created_at"?: string,"domain_tokens"?: (string)[],"id"?: string,"keywords"?: (string)[],"max_ai_calls_per_run"?: number,"max_paid_requests_per_run"?: number,"market_query"?: string | null,"market_sweep"?: boolean,"market_sweep_at"?: string | null,"max_usd_per_run"?: number,"monitoring_enabled"?: boolean,"monitoring_interval_hours"?: number,"name": string,"next_scan_at"?: string | null,"official_domains"?: (string)[],"org_id": string,"products"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "aliases"?: (string)[],"authorized_domains"?: (string)[],"category_terms"?: (string)[],"countries"?: (string)[],"created_at"?: string,"domain_tokens"?: (string)[],"id"?: string,"keywords"?: (string)[],"max_ai_calls_per_run"?: number,"max_paid_requests_per_run"?: number,"market_query"?: string | null,"market_sweep"?: boolean,"market_sweep_at"?: string | null,"max_usd_per_run"?: number,"monitoring_enabled"?: boolean,"monitoring_interval_hours"?: number,"name"?: string,"next_scan_at"?: string | null,"official_domains"?: (string)[],"org_id"?: string,"products"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "brands_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "brands_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"case_decisions": {
                  Row: {
                    "action": string,"case_id": string,"channel": string | null,"comment": string | null,"created_at": string,"decision": string,"evidence_version": string,"id": number,"org_id": string,"recorded_by_staff": boolean,"target_url": string,"user_email": string | null,"user_id": string,"user_role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"case_id": string,"channel"?: string | null,"comment"?: string | null,"created_at"?: string,"decision": string,"evidence_version": string,"id"?: never,"org_id": string,"recorded_by_staff"?: boolean,"target_url": string,"user_email"?: string | null,"user_id": string,"user_role": string
                  }
                  Update: {
                    "action"?: string,"case_id"?: string,"channel"?: string | null,"comment"?: string | null,"created_at"?: string,"decision"?: string,"evidence_version"?: string,"id"?: never,"org_id"?: string,"recorded_by_staff"?: boolean,"target_url"?: string,"user_email"?: string | null,"user_id"?: string,"user_role"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "case_decisions_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "case_decisions_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "portal_cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "case_decisions_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "case_decisions_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"case_events": {
                  Row: {
                    "actor": string | null,"case_id": string,"created_at": string,"data": Json | null,"from_status": string | null,"id": number,"kind": string,"note": string | null,"org_id": string,"to_status": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor"?: string | null,"case_id": string,"created_at"?: string,"data"?: Json | null,"from_status"?: string | null,"id"?: never,"kind": string,"note"?: string | null,"org_id": string,"to_status"?: string | null
                  }
                  Update: {
                    "actor"?: string | null,"case_id"?: string,"created_at"?: string,"data"?: Json | null,"from_status"?: string | null,"id"?: never,"kind"?: string,"note"?: string | null,"org_id"?: string,"to_status"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "case_events_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "case_events_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "portal_cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "case_events_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "case_events_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"case_messages": {
                  Row: {
                    "author": string | null,"author_kind": string,"body": string,"case_id": string | null,"created_at": string,"handled_at": string | null,"id": number,"kind": string,"org_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author"?: string | null,"author_kind": string,"body": string,"case_id"?: string | null,"created_at"?: string,"handled_at"?: string | null,"id"?: never,"kind"?: string,"org_id": string
                  }
                  Update: {
                    "author"?: string | null,"author_kind"?: string,"body"?: string,"case_id"?: string | null,"created_at"?: string,"handled_at"?: string | null,"id"?: never,"kind"?: string,"org_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "case_messages_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "case_messages_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "portal_cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "case_messages_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "case_messages_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"cases": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"assigned_to": string | null,"brand_id": string,"channel": string | null,"created_at": string,"created_by": string | null,"customer_category": string | null,"customer_summary": string | null,"customer_title": string | null,"finding_id": string | null,"follow_up_at": string | null,"id": string,"org_id": string,"priority": string,"proposed_action": string | null,"published_at": string | null,"recommended_action": string | null,"removal_basis": string | null,"removal_verified_at": string | null,"risk_level": string | null,"status": string,"target_url": string,"threat_type": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"assigned_to"?: string | null,"brand_id": string,"channel"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_category"?: string | null,"customer_summary"?: string | null,"customer_title"?: string | null,"finding_id"?: string | null,"follow_up_at"?: string | null,"id"?: string,"org_id": string,"priority"?: string,"proposed_action"?: string | null,"published_at"?: string | null,"recommended_action"?: string | null,"removal_basis"?: string | null,"removal_verified_at"?: string | null,"risk_level"?: string | null,"status"?: string,"target_url": string,"threat_type"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"assigned_to"?: string | null,"brand_id"?: string,"channel"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_category"?: string | null,"customer_summary"?: string | null,"customer_title"?: string | null,"finding_id"?: string | null,"follow_up_at"?: string | null,"id"?: string,"org_id"?: string,"priority"?: string,"proposed_action"?: string | null,"published_at"?: string | null,"recommended_action"?: string | null,"removal_basis"?: string | null,"removal_verified_at"?: string | null,"risk_level"?: string | null,"status"?: string,"target_url"?: string,"threat_type"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cases_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cases_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "portal_brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cases_finding_id_fkey"
      columns: ["finding_id"]
isOneToOne: false
      referencedRelation: "findings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cases_finding_id_fkey"
      columns: ["finding_id"]
isOneToOne: false
      referencedRelation: "portal_findings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cases_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cases_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"complaints": {
                  Row: {
                    "body": string,"case_id": string,"channel": string,"complaint_type": string | null,"created_at": string,"created_by": string | null,"external_reference": string | null,"follow_up_at": string | null,"id": string,"last_response_at": string | null,"org_id": string,"outcome": string,"recipient": string,"status": string,"subject": string,"submission_method": string | null,"submitted_at": string | null,"submitted_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"case_id": string,"channel": string,"complaint_type"?: string | null,"created_at"?: string,"created_by"?: string | null,"external_reference"?: string | null,"follow_up_at"?: string | null,"id"?: string,"last_response_at"?: string | null,"org_id": string,"outcome"?: string,"recipient": string,"status"?: string,"subject": string,"submission_method"?: string | null,"submitted_at"?: string | null,"submitted_by"?: string | null
                  }
                  Update: {
                    "body"?: string,"case_id"?: string,"channel"?: string,"complaint_type"?: string | null,"created_at"?: string,"created_by"?: string | null,"external_reference"?: string | null,"follow_up_at"?: string | null,"id"?: string,"last_response_at"?: string | null,"org_id"?: string,"outcome"?: string,"recipient"?: string,"status"?: string,"subject"?: string,"submission_method"?: string | null,"submitted_at"?: string | null,"submitted_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "complaints_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "complaints_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "portal_cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "complaints_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "complaints_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"evidence": {
                  Row: {
                    "bytes": number | null,"captured_at": string | null,"case_id": string | null,"content_type": string | null,"created_at": string,"customer_visible": boolean,"description": string | null,"file_name": string,"finding_id": string | null,"id": string,"kind": string,"org_id": string,"sha256": string,"source_url": string | null,"storage_path": string,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bytes"?: number | null,"captured_at"?: string | null,"case_id"?: string | null,"content_type"?: string | null,"created_at"?: string,"customer_visible"?: boolean,"description"?: string | null,"file_name": string,"finding_id"?: string | null,"id"?: string,"kind": string,"org_id": string,"sha256": string,"source_url"?: string | null,"storage_path": string,"uploaded_by"?: string | null
                  }
                  Update: {
                    "bytes"?: number | null,"captured_at"?: string | null,"case_id"?: string | null,"content_type"?: string | null,"created_at"?: string,"customer_visible"?: boolean,"description"?: string | null,"file_name"?: string,"finding_id"?: string | null,"id"?: string,"kind"?: string,"org_id"?: string,"sha256"?: string,"source_url"?: string | null,"storage_path"?: string,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "evidence_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evidence_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "portal_cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evidence_finding_id_fkey"
      columns: ["finding_id"]
isOneToOne: false
      referencedRelation: "findings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evidence_finding_id_fkey"
      columns: ["finding_id"]
isOneToOne: false
      referencedRelation: "portal_findings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evidence_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evidence_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"finding_decisions": {
                  Row: {
                    "actor": string | null,"created_at": string,"decision": string,"finding_id": string,"from_category": string | null,"from_status": string | null,"id": number,"org_id": string,"reason": string | null,"to_category": string | null,"to_status": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor"?: string | null,"created_at"?: string,"decision": string,"finding_id": string,"from_category"?: string | null,"from_status"?: string | null,"id"?: never,"org_id": string,"reason"?: string | null,"to_category"?: string | null,"to_status"?: string | null
                  }
                  Update: {
                    "actor"?: string | null,"created_at"?: string,"decision"?: string,"finding_id"?: string,"from_category"?: string | null,"from_status"?: string | null,"id"?: never,"org_id"?: string,"reason"?: string | null,"to_category"?: string | null,"to_status"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "finding_decisions_finding_id_fkey"
      columns: ["finding_id"]
isOneToOne: false
      referencedRelation: "findings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "finding_decisions_finding_id_fkey"
      columns: ["finding_id"]
isOneToOne: false
      referencedRelation: "portal_findings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "finding_decisions_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "finding_decisions_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"findings": {
                  Row: {
                    "ai": Json | null,"assessment": Json | null,"brand_id": string,"candidate_key": string,"case_id": string | null,"category": string | null,"facts": NonNullable<Json>,"first_seen": string,"human_category": string | null,"id": string,"inspected_at": string | null,"last_scan_id": string | null,"last_seen": string,"merged_into": string | null,"normalized_url": string,"org_id": string,"registrable_domain": string,"report_conclusion": string | null,"report_note": string | null,"report_sources": Json,"retrieval": string,"review_note": string | null,"review_status": string,"reviewed_at": string | null,"reviewed_by": string | null,"score": number,"site_check": Json | null,"site_checked_at": string | null,"site_status": string | null,"sources": (string)[],"url": string,"visible_to_customer": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "ai"?: Json | null,"assessment"?: Json | null,"brand_id": string,"candidate_key": string,"case_id"?: string | null,"category"?: string | null,"facts"?: NonNullable<Json>,"first_seen": string,"human_category"?: string | null,"id"?: string,"inspected_at"?: string | null,"last_scan_id"?: string | null,"last_seen": string,"merged_into"?: string | null,"normalized_url": string,"org_id": string,"registrable_domain": string,"report_conclusion"?: string | null,"report_note"?: string | null,"report_sources"?: Json,"retrieval"?: string,"review_note"?: string | null,"review_status"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"score"?: number,"site_check"?: Json | null,"site_checked_at"?: string | null,"site_status"?: string | null,"sources"?: (string)[],"url": string,"visible_to_customer"?: boolean
                  }
                  Update: {
                    "ai"?: Json | null,"assessment"?: Json | null,"brand_id"?: string,"candidate_key"?: string,"case_id"?: string | null,"category"?: string | null,"facts"?: NonNullable<Json>,"first_seen"?: string,"human_category"?: string | null,"id"?: string,"inspected_at"?: string | null,"last_scan_id"?: string | null,"last_seen"?: string,"merged_into"?: string | null,"normalized_url"?: string,"org_id"?: string,"registrable_domain"?: string,"report_conclusion"?: string | null,"report_note"?: string | null,"report_sources"?: Json,"retrieval"?: string,"review_note"?: string | null,"review_status"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"score"?: number,"site_check"?: Json | null,"site_checked_at"?: string | null,"site_status"?: string | null,"sources"?: (string)[],"url"?: string,"visible_to_customer"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "findings_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "portal_brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "portal_cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_last_scan_id_fkey"
      columns: ["last_scan_id"]
isOneToOne: false
      referencedRelation: "portal_scans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_last_scan_id_fkey"
      columns: ["last_scan_id"]
isOneToOne: false
      referencedRelation: "scans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_merged_into_fkey"
      columns: ["merged_into"]
isOneToOne: false
      referencedRelation: "findings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_merged_into_fkey"
      columns: ["merged_into"]
isOneToOne: false
      referencedRelation: "portal_findings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"jobs": {
                  Row: {
                    "attempts": number,"created_at": string,"dedupe_key": string | null,"finished_at": string | null,"id": number,"kind": string,"last_error": string | null,"locked_by": string | null,"locked_until": string | null,"max_attempts": number,"payload": NonNullable<Json>,"run_after": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"dedupe_key"?: string | null,"finished_at"?: string | null,"id"?: never,"kind": string,"last_error"?: string | null,"locked_by"?: string | null,"locked_until"?: string | null,"max_attempts"?: number,"payload"?: NonNullable<Json>,"run_after"?: string,"status"?: string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"dedupe_key"?: string | null,"finished_at"?: string | null,"id"?: never,"kind"?: string,"last_error"?: string | null,"locked_by"?: string | null,"locked_until"?: string | null,"max_attempts"?: number,"payload"?: NonNullable<Json>,"run_after"?: string,"status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"org_members": {
                  Row: {
                    "created_at": string,"notify": NonNullable<Json>,"org_id": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"notify"?: NonNullable<Json>,"org_id": string,"role"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"notify"?: NonNullable<Json>,"org_id"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "org_members_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "org_members_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "account_manager": string | null,"contact_email": string | null,"contact_name": string | null,"converted_at": string | null,"country": string | null,"created_at": string,"created_by": string | null,"id": string,"monthly_fee_eur": number | null,"name": string,"notes": string | null,"plan": string | null,"source": string | null,"stage": string,"updated_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_manager"?: string | null,"contact_email"?: string | null,"contact_name"?: string | null,"converted_at"?: string | null,"country"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"monthly_fee_eur"?: number | null,"name": string,"notes"?: string | null,"plan"?: string | null,"source"?: string | null,"stage"?: string,"updated_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "account_manager"?: string | null,"contact_email"?: string | null,"contact_name"?: string | null,"converted_at"?: string | null,"country"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"monthly_fee_eur"?: number | null,"name"?: string,"notes"?: string | null,"plan"?: string | null,"source"?: string | null,"stage"?: string,"updated_at"?: string,"website"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"scan_requests": {
                  Row: {
                    "company": string,"contact_name": string | null,"created_at": string,"email": string,"handled_at": string | null,"handled_by": string | null,"id": string,"ip_hash": string,"message": string | null,"org_id": string | null,"status": string,"website": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company": string,"contact_name"?: string | null,"created_at"?: string,"email": string,"handled_at"?: string | null,"handled_by"?: string | null,"id"?: string,"ip_hash": string,"message"?: string | null,"org_id"?: string | null,"status"?: string,"website": string
                  }
                  Update: {
                    "company"?: string,"contact_name"?: string | null,"created_at"?: string,"email"?: string,"handled_at"?: string | null,"handled_by"?: string | null,"id"?: string,"ip_hash"?: string,"message"?: string | null,"org_id"?: string | null,"status"?: string,"website"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "scan_requests_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scan_requests_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"scans": {
                  Row: {
                    "brand_id": string,"created_at": string,"error": string | null,"finished_at": string | null,"id": string,"kind": string,"metrics": Json | null,"options": NonNullable<Json>,"org_id": string,"pending_search": NonNullable<Json>,"requested_by": string | null,"started_at": string | null,"status": string,"usage": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"created_at"?: string,"error"?: string | null,"finished_at"?: string | null,"id"?: string,"kind"?: string,"metrics"?: Json | null,"options"?: NonNullable<Json>,"org_id": string,"pending_search"?: NonNullable<Json>,"requested_by"?: string | null,"started_at"?: string | null,"status"?: string,"usage"?: Json | null
                  }
                  Update: {
                    "brand_id"?: string,"created_at"?: string,"error"?: string | null,"finished_at"?: string | null,"id"?: string,"kind"?: string,"metrics"?: Json | null,"options"?: NonNullable<Json>,"org_id"?: string,"pending_search"?: NonNullable<Json>,"requested_by"?: string | null,"started_at"?: string | null,"status"?: string,"usage"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "scans_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scans_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "portal_brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scans_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scans_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"staff": {
                  Row: {
                    "contact_email": string | null,"created_at": string,"display_name": string | null,"phone": string | null,"role": string,"title": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contact_email"?: string | null,"created_at"?: string,"display_name"?: string | null,"phone"?: string | null,"role"?: string,"title"?: string | null,"user_id": string
                  }
                  Update: {
                    "contact_email"?: string | null,"created_at"?: string,"display_name"?: string | null,"phone"?: string | null,"role"?: string,"title"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "portal_brands": {
                  Row: {
                    "aliases": (string)[],"authorized_domains": (string)[],"countries": (string)[],"id": string,"last_scan_at": string | null,"monitoring_enabled": boolean,"monitoring_interval_hours": number,"name": string,"official_domains": (string)[],"org_id": string,"products": NonNullable<Json>,"scans_30d": number | null
                  }
                  ComputedFields: never
                  Insert: {
                           "aliases"?: (string)[] | null,"authorized_domains"?: (string)[] | null,"countries"?: (string)[] | null,"id"?: string | null,"last_scan_at"?: never,"monitoring_enabled"?: boolean | null,"monitoring_interval_hours"?: number | null,"name"?: string | null,"official_domains"?: (string)[] | null,"org_id"?: string | null,"products"?: Json | null,"scans_30d"?: never
                         }
                        Update: {
                           "aliases"?: (string)[] | null,"authorized_domains"?: (string)[] | null,"countries"?: (string)[] | null,"id"?: string | null,"last_scan_at"?: never,"monitoring_enabled"?: boolean | null,"monitoring_interval_hours"?: number | null,"name"?: string | null,"official_domains"?: (string)[] | null,"org_id"?: string | null,"products"?: Json | null,"scans_30d"?: never
                         }
                        Relationships: [
                    {
      foreignKeyName: "brands_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "brands_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"portal_case_events": {
                  Row: {
                    "case_id": string,"created_at": string,"customer_note": string | null,"id": number,"kind": string,"org_id": string,"to_status": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "case_id"?: string | null,"created_at"?: string | null,"customer_note"?: never,"id"?: number | null,"kind"?: string | null,"org_id"?: string | null,"to_status"?: string | null
                         }
                        Update: {
                           "case_id"?: string | null,"created_at"?: string | null,"customer_note"?: never,"id"?: number | null,"kind"?: string | null,"org_id"?: string | null,"to_status"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "case_events_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "case_events_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "portal_cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "case_events_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "case_events_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"portal_cases": {
                  Row: {
                    "approved_at": string | null,"brand_id": string,"brand_name": string,"category": string | null,"channel": string | null,"created_at": string,"evidence_count": number | null,"first_seen": string | null,"id": string,"org_id": string,"proposed_action": string | null,"published_at": string | null,"recommended_action": string | null,"removal_basis": string | null,"removal_verified_at": string | null,"removed_at": string | null,"risk_level": string | null,"specialist": string | null,"status": string,"submitted_at": string | null,"summary": string | null,"target_url": string,"title": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "cases_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cases_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "portal_brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cases_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cases_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"portal_complaints": {
                  Row: {
                    "body": string,"case_id": string,"channel": string,"created_at": string,"external_reference": string | null,"id": string,"last_response_at": string | null,"org_id": string,"outcome": string,"recipient": string,"status": string,"subject": string,"submitted_at": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "complaints_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "complaints_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "portal_cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "complaints_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "complaints_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"portal_evidence": {
                  Row: {
                    "bytes": number | null,"captured_at": string | null,"case_id": string | null,"content_type": string | null,"created_at": string,"description": string | null,"file_name": string,"finding_id": string | null,"id": string,"kind": string,"org_id": string,"sha256": string,"storage_path": string
                  }
                  ComputedFields: never
                  Insert: {
                           "bytes"?: number | null,"captured_at"?: string | null,"case_id"?: string | null,"content_type"?: string | null,"created_at"?: string | null,"description"?: string | null,"file_name"?: string | null,"finding_id"?: string | null,"id"?: string | null,"kind"?: string | null,"org_id"?: string | null,"sha256"?: string | null,"storage_path"?: string | null
                         }
                        Update: {
                           "bytes"?: number | null,"captured_at"?: string | null,"case_id"?: string | null,"content_type"?: string | null,"created_at"?: string | null,"description"?: string | null,"file_name"?: string | null,"finding_id"?: string | null,"id"?: string | null,"kind"?: string | null,"org_id"?: string | null,"sha256"?: string | null,"storage_path"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "evidence_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evidence_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "portal_cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evidence_finding_id_fkey"
      columns: ["finding_id"]
isOneToOne: false
      referencedRelation: "findings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evidence_finding_id_fkey"
      columns: ["finding_id"]
isOneToOne: false
      referencedRelation: "portal_findings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evidence_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evidence_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"portal_findings": {
                  Row: {
                    "ad": Json | null,"availability": string | null,"brand_id": string,"case_id": string | null,"category": string | null,"currency": string | null,"domain": Json | null,"first_seen": string,"id": string,"last_seen": string,"org_id": string,"photo": Json | null,"price": string | null,"registrable_domain": string,"review_status": string,"seller": string | null,"title": string | null,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                           "ad"?: never,"availability"?: never,"brand_id"?: string | null,"case_id"?: string | null,"category"?: never,"currency"?: never,"domain"?: never,"first_seen"?: string | null,"id"?: string | null,"last_seen"?: string | null,"org_id"?: string | null,"photo"?: never,"price"?: never,"registrable_domain"?: string | null,"review_status"?: string | null,"seller"?: never,"title"?: never,"url"?: string | null
                         }
                        Update: {
                           "ad"?: never,"availability"?: never,"brand_id"?: string | null,"case_id"?: string | null,"category"?: never,"currency"?: never,"domain"?: never,"first_seen"?: string | null,"id"?: string | null,"last_seen"?: string | null,"org_id"?: string | null,"photo"?: never,"price"?: never,"registrable_domain"?: string | null,"review_status"?: string | null,"seller"?: never,"title"?: never,"url"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "findings_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "portal_brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "portal_cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"portal_members": {
                  Row: {
                    "created_at": string,"email": string | null,"notify": NonNullable<Json>,"org_id": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "org_members_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "org_members_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"portal_organizations": {
                  Row: {
                    "contact_email": string | null,"contact_name": string | null,"contact_phone": string | null,"contact_title": string | null,"id": string,"name": string,"plan": string | null,"stage": string,"website": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"portal_scans": {
                  Row: {
                    "brand_id": string,"finished_at": string | null,"id": string,"org_id": string
                  }
                  ComputedFields: never
                  Insert: {
                           "brand_id"?: string | null,"finished_at"?: string | null,"id"?: string | null,"org_id"?: string | null
                         }
                        Update: {
                           "brand_id"?: string | null,"finished_at"?: string | null,"id"?: string | null,"org_id"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "scans_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scans_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "portal_brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scans_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "scans_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "portal_organizations"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "ct_add_daily":
{ Args: { "p_bytes": number,"p_cpu_ms": number,"p_entries": number,"p_errors": number,"p_log": string,"p_matches": number,"p_skipped": number,"p_tiles": number }; Returns: undefined
                           },
"ct_claim_logs":
{ Args: { "p_lease_seconds"?: number,"p_owner": string }; Returns: Database["public"]["Tables"]["ct_logs"]["Row"][]
                           },
"ct_record_matches":
{ Args: { "p_matches": Json }; Returns: number
                           },
"approve_case":
{ Args: { "p_case": string,"p_note"?: string }; Returns: undefined
                           },
"case_evidence_version":
{ Args: { "p_case": string }; Returns: string
                           },
"case_published":
{ Args: { "p_case": string }; Returns: boolean
                           },
"case_published_in":
{ Args: { "p_case": string,"p_org": string }; Returns: boolean
                           },
"claim_job":
{ Args: { "p_lease_seconds"?: number,"p_worker": string }; Returns: {
              "attempts": number,
"created_at": string,
"dedupe_key": string | null,
"finished_at": string | null,
"id": number,
"kind": string,
"last_error": string | null,
"locked_by": string | null,
"locked_until": string | null,
"max_attempts": number,
"payload": NonNullable<Json>,
"run_after": string,
"status": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "jobs"
        isOneToOne: false
        isSetofReturn: true
      } },
"decide_case":
{ Args: { "p_case": string,"p_comment"?: string,"p_decision": string,"p_evidence_version"?: string }; Returns: undefined
                           },
"fail_exhausted_jobs":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"is_member":
{ Args: { "p_org": string }; Returns: boolean
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"member_role":
{ Args: { "p_org": string }; Returns: string
                           },
"set_member_role":
{ Args: { "p_org": string,"p_role": string,"p_user": string }; Returns: undefined
                           },
"set_my_notify":
{ Args: { "p_notify": Json,"p_org": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
