from app.models import CoverLetter, Job, Profile, Resume


def seed(client, headers):
    profile = dict(full_name="Mira Raj", email="mira@example.com", skills=["SQL", "R&D"],
                   education=[dict(school="College", degree="BE", year="2025")],
                   projects=[dict(name="Sales",description="A < B & C",tech=["SQLite"])])
    assert client.put("/profile", json=profile, headers=headers).status_code == 200


def posting(client, headers, suffix="1"):
    return client.post("/workspace/jobs", json=dict(
        title="Analyst", company="Blue", url="https://example.org/jobs/"+suffix,
        skills="SQL, Excel", remote=True),headers=headers).json()


def test_library_auth_and_new_user(client, auth_headers):
    assert client.get("/workspace").status_code == 401
    assert client.put("/resumes/master",headers=auth_headers,json={"summary":"Hi"}).status_code==400
    assert client.get("/workspace",headers=auth_headers).json()==dict(applications=[],letters=[],resumes=[])


def test_master_versions_and_downloads(client, auth_headers):
    seed(client,auth_headers)
    def save(text):
        return client.put("/resumes/master",json=dict(summary=text),headers=auth_headers).json()
    first=save("SQL & BI")
    assert save("SQL & BI")["id"]==first["id"]
    second=save("Analyst")
    assert second["id"]!=first["id"]
    drafts=client.get("/workspace",headers=auth_headers).json()["resumes"]
    assert len(drafts)==2 and sum(x["is_master"] for x in drafts)==1
    assert drafts[0]["projects"][0]["name"]=="Sales"
    for fmt,prefix in (("pdf",b"%PDF"),("docx",b"PK")):
        path=f"/resumes/{first['id']}/export.{fmt}"
        assert client.get(path,headers=auth_headers).content.startswith(prefix)


def test_import_track_and_reminder(client, auth_headers):
    seed(client,auth_headers)
    a=posting(client,auth_headers)
    assert posting(client,auth_headers)["id"]==a["id"]
    url=f"/applications/{a['id']}"
    data=dict(notes="Call",status="interviewing",follow_up="2027-01-12")
    assert client.patch(url,headers=auth_headers,json=data).json()["applied_at"]
    def saved():
        return client.get('/workspace',headers=auth_headers).json()['applications'][0]
    assert saved()["follow_up"]=="2027-01-12" and saved()["job"]["title"]=="Analyst"
    assert client.patch(url,headers=auth_headers,json={"follow_up":None}).status_code==200
    assert saved()["follow_up"] is None and saved()["notes"]=="Call"
    for bad in (dict(status=None),dict(follow_up="2027-02-30"),dict(resume_id=100)):
        assert client.patch(url,headers=auth_headers,json=bad).status_code==422
    assert client.get('/jobs',headers=auth_headers).json()[0]["job"]["source"]=="manual"


def test_document_association(client,auth_headers,db_session):
    seed(client,auth_headers)
    one,two=posting(client,auth_headers),posting(client,auth_headers,"2")
    db_session.add(CoverLetter(profile_id=1,job_id=one["job_id"],content="Hello"))
    db_session.commit()
    letter=client.get("/workspace",headers=auth_headers).json()["letters"][0]
    for a,code in [(one,200),(two,422)]:
        assert client.patch(f"/applications/{a['id']}",json=dict(cover_letter_id=letter["id"]),headers=auth_headers).status_code==code
