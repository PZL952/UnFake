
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
      foreignKeyName: "authorizations_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"brands": {
                  Row: {
                    "aliases": (string)[],"authorized_domains": (string)[],"category_terms": (string)[],"countries": (string)[],"created_at": string,"domain_tokens": (string)[],"id": string,"keywords": (string)[],"max_ai_calls_per_run": number,"max_paid_requests_per_run": number,"max_usd_per_run": number,"monitoring_enabled": boolean,"monitoring_interval_hours": number,"name": string,"next_scan_at": string | null,"official_domains": (string)[],"org_id": string,"products": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aliases"?: (string)[],"authorized_domains"?: (string)[],"category_terms"?: (string)[],"countries"?: (string)[],"created_at"?: string,"domain_tokens"?: (string)[],"id"?: string,"keywords"?: (string)[],"max_ai_calls_per_run"?: number,"max_paid_requests_per_run"?: number,"max_usd_per_run"?: number,"monitoring_enabled"?: boolean,"monitoring_interval_hours"?: number,"name": string,"next_scan_at"?: string | null,"official_domains"?: (string)[],"org_id": string,"products"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "aliases"?: (string)[],"authorized_domains"?: (string)[],"category_terms"?: (string)[],"countries"?: (string)[],"created_at"?: string,"domain_tokens"?: (string)[],"id"?: string,"keywords"?: (string)[],"max_ai_calls_per_run"?: number,"max_paid_requests_per_run"?: number,"max_usd_per_run"?: number,"monitoring_enabled"?: boolean,"monitoring_interval_hours"?: number,"name"?: string,"next_scan_at"?: string | null,"official_domains"?: (string)[],"org_id"?: string,"products"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "brands_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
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
      foreignKeyName: "case_events_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"cases": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"brand_id": string,"channel": string | null,"created_at": string,"created_by": string | null,"finding_id": string | null,"id": string,"org_id": string,"status": string,"target_url": string,"threat_type": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"brand_id": string,"channel"?: string | null,"created_at"?: string,"created_by"?: string | null,"finding_id"?: string | null,"id"?: string,"org_id": string,"status"?: string,"target_url": string,"threat_type"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"brand_id"?: string,"channel"?: string | null,"created_at"?: string,"created_by"?: string | null,"finding_id"?: string | null,"id"?: string,"org_id"?: string,"status"?: string,"target_url"?: string,"threat_type"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cases_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cases_finding_id_fkey"
      columns: ["finding_id"]
isOneToOne: false
      referencedRelation: "findings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cases_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"complaints": {
                  Row: {
                    "body": string,"case_id": string,"channel": string,"created_at": string,"created_by": string | null,"external_reference": string | null,"id": string,"org_id": string,"recipient": string,"status": string,"subject": string,"submitted_at": string | null,"submitted_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"case_id": string,"channel": string,"created_at"?: string,"created_by"?: string | null,"external_reference"?: string | null,"id"?: string,"org_id": string,"recipient": string,"status"?: string,"subject": string,"submitted_at"?: string | null,"submitted_by"?: string | null
                  }
                  Update: {
                    "body"?: string,"case_id"?: string,"channel"?: string,"created_at"?: string,"created_by"?: string | null,"external_reference"?: string | null,"id"?: string,"org_id"?: string,"recipient"?: string,"status"?: string,"subject"?: string,"submitted_at"?: string | null,"submitted_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "complaints_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "complaints_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"evidence": {
                  Row: {
                    "bytes": number | null,"captured_at": string | null,"case_id": string | null,"content_type": string | null,"created_at": string,"description": string | null,"file_name": string,"finding_id": string | null,"id": string,"kind": string,"org_id": string,"sha256": string,"source_url": string | null,"storage_path": string,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bytes"?: number | null,"captured_at"?: string | null,"case_id"?: string | null,"content_type"?: string | null,"created_at"?: string,"description"?: string | null,"file_name": string,"finding_id"?: string | null,"id"?: string,"kind": string,"org_id": string,"sha256": string,"source_url"?: string | null,"storage_path": string,"uploaded_by"?: string | null
                  }
                  Update: {
                    "bytes"?: number | null,"captured_at"?: string | null,"case_id"?: string | null,"content_type"?: string | null,"created_at"?: string,"description"?: string | null,"file_name"?: string,"finding_id"?: string | null,"id"?: string,"kind"?: string,"org_id"?: string,"sha256"?: string,"source_url"?: string | null,"storage_path"?: string,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "evidence_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evidence_finding_id_fkey"
      columns: ["finding_id"]
isOneToOne: false
      referencedRelation: "findings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evidence_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"findings": {
                  Row: {
                    "ai": Json | null,"assessment": Json | null,"brand_id": string,"candidate_key": string,"category": string | null,"facts": NonNullable<Json>,"first_seen": string,"id": string,"inspected_at": string | null,"last_scan_id": string | null,"last_seen": string,"normalized_url": string,"org_id": string,"registrable_domain": string,"retrieval": string,"review_note": string | null,"review_status": string,"reviewed_at": string | null,"reviewed_by": string | null,"score": number,"sources": (string)[],"url": string,"visible_to_customer": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "ai"?: Json | null,"assessment"?: Json | null,"brand_id": string,"candidate_key": string,"category"?: string | null,"facts"?: NonNullable<Json>,"first_seen": string,"id"?: string,"inspected_at"?: string | null,"last_scan_id"?: string | null,"last_seen": string,"normalized_url": string,"org_id": string,"registrable_domain": string,"retrieval"?: string,"review_note"?: string | null,"review_status"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"score"?: number,"sources"?: (string)[],"url": string,"visible_to_customer"?: boolean
                  }
                  Update: {
                    "ai"?: Json | null,"assessment"?: Json | null,"brand_id"?: string,"candidate_key"?: string,"category"?: string | null,"facts"?: NonNullable<Json>,"first_seen"?: string,"id"?: string,"inspected_at"?: string | null,"last_scan_id"?: string | null,"last_seen"?: string,"normalized_url"?: string,"org_id"?: string,"registrable_domain"?: string,"retrieval"?: string,"review_note"?: string | null,"review_status"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"score"?: number,"sources"?: (string)[],"url"?: string,"visible_to_customer"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "findings_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_last_scan_id_fkey"
      columns: ["last_scan_id"]
isOneToOne: false
      referencedRelation: "scans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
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
                    "created_at": string,"org_id": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"org_id": string,"role"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"org_id"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "org_members_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "contact_email": string | null,"contact_name": string | null,"converted_at": string | null,"country": string | null,"created_at": string,"created_by": string | null,"id": string,"monthly_fee_eur": number | null,"name": string,"notes": string | null,"plan": string | null,"source": string | null,"stage": string,"updated_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "contact_email"?: string | null,"contact_name"?: string | null,"converted_at"?: string | null,"country"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"monthly_fee_eur"?: number | null,"name": string,"notes"?: string | null,"plan"?: string | null,"source"?: string | null,"stage"?: string,"updated_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "contact_email"?: string | null,"contact_name"?: string | null,"converted_at"?: string | null,"country"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"monthly_fee_eur"?: number | null,"name"?: string,"notes"?: string | null,"plan"?: string | null,"source"?: string | null,"stage"?: string,"updated_at"?: string,"website"?: string | null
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
      foreignKeyName: "scans_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"site_identifiers": {
                  Row: {
                    "brand_id": string,"first_seen": string,"id": number,"kind": string,"last_seen": string,"org_id": string,"registrable_domain": string,"role": string,"source_url": string | null,"value": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_id": string,"first_seen"?: string,"id"?: never,"kind": string,"last_seen"?: string,"org_id": string,"registrable_domain": string,"role"?: string,"source_url"?: string | null,"value": string
                  }
                  Update: {
                    "brand_id"?: string,"first_seen"?: string,"id"?: never,"kind"?: string,"last_seen"?: string,"org_id"?: string,"registrable_domain"?: string,"role"?: string,"source_url"?: string | null,"value"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "site_identifiers_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "site_identifiers_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"staff": {
                  Row: {
                    "created_at": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"role"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "approve_case":
{ Args: { "p_case": string,"p_note"?: string }; Returns: undefined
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
"fail_exhausted_jobs":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"is_member":
{ Args: { "p_org": string }; Returns: boolean
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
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
