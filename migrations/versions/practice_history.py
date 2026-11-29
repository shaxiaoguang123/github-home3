from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade():
    op.execute("alter table practice add column mode text")
    op.execute("alter table practice add column started text")
    op.execute("alter table practice add column finished text")
    op.execute(
        "alter table reviews add column practice_id integer references practice(id) on delete set null"
    )
    op.execute("create index idx_session_reviews on reviews(practice_id,id)")
