import { ExternalLink, FileText } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../ui/dialog'
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar'
import { Button } from '../ui/button'

export function ResumeLink({ profile }) {
    if (!/^https?:\/\//i.test(profile?.resume || '')) {
        return <span className="text-muted-foreground">No resume uploaded</span>
    }
    return (
        <a href={profile.resume} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-2 font-medium text-[#6A38C2] hover:underline">
            <FileText size={16} className="shrink-0" />
            {profile.resumeOriginalName || 'View resume'}
            <ExternalLink size={14} className="shrink-0" />
        </a>
    )
}

export default function ApplicantProfile({ application, jobTitle, saving, onDecision }) {
    const { applicant, status } = application
    if (!applicant) return <span>Applicant unavailable</span>
    const { fullname, email, phoneNumber, profile = {} } = applicant
    const years = profile.experience
    const experience = years === 0 ? 'Fresher' : Number.isFinite(years) ? years + (years === 1 ? ' year' : ' years') : null

    return (
        <Dialog>
            <DialogTrigger className="rounded text-left font-semibold text-[#6A38C2] underline underline-offset-4 hover:text-purple-900">
                {fullname}
            </DialogTrigger>
            <DialogContent className="max-h-[90dvh] w-[94vw] max-w-xl gap-5 overflow-y-auto rounded-xl text-sm [overflow-wrap:anywhere]">
                <div className="flex items-center gap-3 pr-6">
                    <Avatar className="h-14 w-14">
                        <AvatarImage src={profile.profilePhoto || undefined} alt="" />
                        <AvatarFallback className="bg-purple-100 font-semibold text-purple-800">
                            {fullname.split(' ').map(word => word[0]).slice(0, 2).join('')}
                        </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                        <DialogTitle className="text-xl">{fullname}</DialogTitle>
                        <DialogDescription>Applied for {jobTitle} on {application.createdAt.slice(0, 10)}</DialogDescription>
                    </div>
                </div>
                {profile.bio && <p className="whitespace-pre-line text-gray-700">{profile.bio}</p>}
                <dl className="grid gap-3 rounded-lg bg-gray-50 p-4 sm:grid-cols-2">
                    <div><dt className="text-muted-foreground">Email</dt><dd><a href={'mailto:' + email}>{email}</a></dd></div>
                    <div><dt className="text-muted-foreground">Phone</dt><dd><a href={'tel:' + phoneNumber}>{phoneNumber}</a></dd></div>
                    <div><dt className="text-muted-foreground">Location</dt><dd>{profile.location || 'Not provided'}</dd></div>
                    <div><dt className="text-muted-foreground">Experience</dt><dd>{experience || 'Not provided'}</dd></div>
                </dl>
                <section>
                    <h3 className="mb-2 font-semibold">Skills</h3>
                    <div className="flex flex-wrap gap-2">
                        {profile.skills?.length ? profile.skills.map(skill =>
                            <span key={skill} className="rounded-full bg-purple-50 px-3 py-1 text-xs font-medium text-purple-800">{skill}</span>
                        ) : 'No skills listed'}
                    </div>
                </section>
                {profile.projects?.length > 0 && <section>
                    <h3 className="mb-1 font-semibold">Projects</h3>
                    <ul className="list-disc pl-5">{profile.projects.map(project => <li key={project}>{project}</li>)}</ul>
                </section>}
                {profile.preferredRoles?.length > 0 && <p><strong>Preferred roles</strong> · {profile.preferredRoles.join(', ')}</p>}
                {profile.preferredLocations?.length > 0 && <p><strong>Preferred locations</strong> · {profile.preferredLocations.join(', ')}</p>}
                <section>
                    <h3 className="mb-1 font-semibold">Resume</h3>
                    <ResumeLink profile={profile} />
                </section>
                <div className="flex flex-wrap items-center gap-2 border-t pt-4">
                    <span role="status" className="mr-auto font-medium capitalize">{saving ? 'Saving…' : status}</span>
                    <Button variant="outline" className="text-red-700" disabled={saving || status === 'rejected'}
                        onClick={() => onDecision('rejected', application._id)}>Reject</Button>
                    <Button className="bg-[#6A38C2] hover:bg-purple-800" disabled={saving || status === 'accepted'}
                        onClick={() => onDecision('accepted', application._id)}>Accept</Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
