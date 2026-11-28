from alembic import op

revision = "0001"
down_revision = None


def upgrade():
    tables = [
        "config(key text primary key,value text not null)",
        "sessions(token text primary key,expires real not null)",
        "category(id integer primary key,name text not null unique,parent integer references category on delete set null)",
        "content(id integer primary key,kind text not null,title text not null,body text not null,tags text not null,category integer references category on delete set null,public integer not null,meta text not null,updated text not null)",
        "versions(id integer primary key,item integer references content on delete cascade,payload text not null,at text not null)",
        "practice(id integer primary key,queue text not null,pos integer not null default 0)",
        "reviews(id integer primary key,item integer references content on delete set null,rating integer not null,answer text,at text not null,log text not null)",
        "cards(item integer primary key references content on delete cascade,state text not null,due text not null)",
        "plans(id integer primary key,title text not null,type text not null,parent integer references plans on delete set null,due text not null,body text not null)",
        "tasks(id integer primary key,title text not null,plan integer references plans on delete set null,due text not null,done integer default 0,body text not null,completed text)",
        "timers(id integer primary key,start text not null,stop text)",
        "uploads(id integer primary key,name text not null,sha text unique not null,mime text not null,data blob not null)",
        "jobs(id integer primary key,file integer references uploads on delete restrict,status text not null,pages text default '[]',corrected text default '',error text default '',attempt integer default 0)",
        "audit(id integer primary key,action text not null,at text not null)",
    ]
    for table in tables:
        op.execute("create table " + table)
    op.execute("create unique index one_active_timer on timers((1)) where stop is null")
    op.execute("create index idx_content on content(kind,public,updated)")
    op.execute("create index idx_reviews on reviews(at,item)")
    op.execute("create virtual table search using fts5(title,tags,body,tokenize='trigram')")
    op.execute(
        "create trigger content_ai after insert on content begin insert into search(rowid,title,tags,body) values(new.id,new.title,new.tags,new.body); end"
    )
    op.execute(
        "create trigger content_au after update on content begin delete from search where rowid=old.id; insert into search(rowid,title,tags,body) values(new.id,new.title,new.tags,new.body); end"
    )
    op.execute(
        "create trigger content_ad after delete on content begin delete from search where rowid=old.id; end"
    )
