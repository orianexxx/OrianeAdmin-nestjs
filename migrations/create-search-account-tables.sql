-- Create search_account_jobs table
CREATE TABLE search_account_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
    keywords TEXT[] NOT NULL,
    total_keywords INTEGER NOT NULL,
    processed_keywords INTEGER NOT NULL DEFAULT 0,
    total_found_accounts INTEGER NOT NULL DEFAULT 0,
    filtered_accounts INTEGER NOT NULL DEFAULT 0,
    csv_file_url VARCHAR,
    error_message VARCHAR,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE
);

-- Create indexes for search_account_jobs
CREATE INDEX idx_search_account_jobs_status ON search_account_jobs(status);

-- Create search_account_results table
CREATE TABLE search_account_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    job_id UUID NOT NULL,
    keyword VARCHAR NOT NULL,
    username VARCHAR NOT NULL,
    user_pk VARCHAR NOT NULL,
    full_name VARCHAR,
    is_private BOOLEAN NOT NULL,
    profile_pic_url VARCHAR,
    is_verified BOOLEAN NOT NULL,
    media_count INTEGER NOT NULL,
    follower_count INTEGER NOT NULL,
    following_count INTEGER NOT NULL,
    biography TEXT,
    external_url VARCHAR,
    account_type VARCHAR,
    is_business BOOLEAN NOT NULL,
    category VARCHAR,
    passed_filter BOOLEAN NOT NULL DEFAULT false,
    filter_reason VARCHAR,
    FOREIGN KEY (job_id) REFERENCES search_account_jobs(id) ON DELETE CASCADE
);

-- Create indexes for search_account_results
CREATE INDEX idx_search_account_results_job_id ON search_account_results(job_id);
CREATE INDEX idx_search_account_results_username ON search_account_results(username);

-- Update updated_at trigger for search_account_jobs
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_search_account_jobs_updated_at 
    BEFORE UPDATE ON search_account_jobs 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
