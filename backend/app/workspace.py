"""Single-user document library, manual job entry and complete tracking data."""
from dataclasses import asdict
from hashlib import sha256
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, HttpUrl
from sqlalchemy.orm import Session

from app.auth import require_auth
from app.config import get_settings
from app.database import get_db
from app.matching import score_job
from app.models import Application, CoverLetter, FollowUp, Job, JobScore, Profile, Resume
from app.schemas import ApplicationOut, CoverLetterOut, ResumeOut

router = APIRouter(tags=["workspace"], dependencies=[Depends(require_auth)])
PROFILE = 1


class Master(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    summary: str = Field(min_length=1, max_length=3000)


class Posting(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=200)
    company: str = Field(min_length=1, max_length=200)
    location: str = Field(default="", max_length=200)
    remote: bool = False
    description: str = Field(default="", max_length=12000)
    skills: str = Field(default="", max_length=1000)
    url: HttpUrl


def profile_for(db):
    profile = db.get(Profile, PROFILE)
    if profile is None:
        raise HTTPException(400, "Create your profile first.")
    return profile


@router.put("/resumes/master", response_model=ResumeOut)
def save_master(data: Master, db: Session = Depends(get_db)):
    """Version masters so already submitted application documents stay unchanged."""
    profile = profile_for(db)
    masters = db.query(Resume).filter_by(profile_id=PROFILE, is_master=True).all()
    fields = {k: getattr(profile, k) for k in ("skills", "work_history", "projects", "education")}
    fields["summary"] = data.summary
    if len(masters) == 1 and all(getattr(masters[0], k) == v for k, v in fields.items()):
        return masters[0]
    for prior in masters:
        prior.is_master = False
        prior.label = f"Earlier master #{prior.id}"
    current = Resume(profile_id=PROFILE, is_master=True, label="Master", **fields)
    db.add(current)
    db.commit()
    db.refresh(current)
    return current


@router.post("/workspace/jobs", response_model=ApplicationOut)
def add_posting(data: Posting, db: Session = Depends(get_db)):
    profile = profile_for(db)
    url = str(data.url)
    if len(url) > 1000 or urlsplit(url).username is not None:
        raise HTTPException(422, "Use a posting URL without credentials, up to 1,000 characters.")
    # Store the reference only. The server never requests this URL.
    job = db.query(Job).filter_by(apply_url=url).first()
    if not job:
        job = Job(
            source="manual", source_job_id=sha256(url.encode()).hexdigest(),
            title=data.title, company=data.company, location=data.location,
            remote=data.remote, description=data.description, apply_url=url,
            tags=list(dict.fromkeys(tag.strip() for tag in data.skills.split(",") if tag.strip()))
        )
        db.add(job)
        db.flush()
        score = score_job(
            get_settings(), profile_skills=profile.skills,
            profile_experience_years=profile.experience_years,
            profile_preferred_locations=profile.preferred_locations,
            profile_remote_ok=profile.remote_ok, profile_min_salary=profile.min_salary,
            job_tags=job.tags, job_location=job.location, job_remote=job.remote,
            job_salary_min=None, job_salary_max=None, job_description=job.description,
        )
        db.add(JobScore(job_id=job.id, profile_id=PROFILE, **asdict(score)))
    saved = db.query(Application).filter_by(job_id=job.id, profile_id=PROFILE).first()
    if not saved:
        saved = Application(job_id=job.id, profile_id=PROFILE)
        db.add(saved)
    db.commit()
    db.refresh(saved)
    return saved


@router.get("/workspace")
def workspace(db: Session = Depends(get_db)):
    # A tracked job may have fallen out of the first 100 ranked vacancies.
    def listing(job):
        return {"title": job.title, "company": job.company, "url": job.apply_url,
                "source": job.source.value, "location": job.location}

    tracked = (db.query(Application, Job, FollowUp)
               .join(Job, Job.id == Application.job_id)
               .outerjoin(FollowUp, FollowUp.application_id == Application.id)
               .filter(Application.profile_id == PROFILE)
               .order_by(Application.updated_at.desc(), Application.id.desc()))
    letters = (db.query(CoverLetter, Job).join(Job, Job.id == CoverLetter.job_id)
               .filter(CoverLetter.profile_id == PROFILE).order_by(CoverLetter.id.desc()))
    resumes = db.query(Resume).filter_by(profile_id=PROFILE).order_by(Resume.id.desc())
    return {
        "applications": [dict(**ApplicationOut.model_validate(a).model_dump(), job=listing(j),
                              follow_up=f.due if f else None) for a,j,f in tracked],
        "letters": [dict(**CoverLetterOut.model_validate(c).model_dump(), job=listing(j)) for c,j in letters],
        "resumes": [ResumeOut.model_validate(r) for r in resumes],
    }
