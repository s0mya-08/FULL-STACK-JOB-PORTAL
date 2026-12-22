import { useState } from 'react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table'
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover'
import { MoreHorizontal } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'
import { setApplicationStatus } from '@/redux/applicationSlice'
import { toast } from 'sonner'
import { APPLICATION_API_END_POINT } from '@/utils/constant'
import axios from 'axios'
import ApplicantProfile, { ResumeLink } from './ApplicantProfile'

const ApplicantsTable = () => {
    const { applicants } = useSelector(store => store.application)
    const dispatch = useDispatch()
    const [savingId, setSavingId] = useState(null)

    const statusHandler = async (status, id) => {   //id — the application ID.
        if (savingId) return
        setSavingId(id)
        try {
            const res = await axios.post(APPLICATION_API_END_POINT + '/status/' + id + '/update', { status }, { withCredentials: true })
            dispatch(setApplicationStatus({ id, status }))
            toast.success(res.data.message)
        } catch (error) {
            toast.error(error.response?.data?.message || 'Could not update the application')
        } finally {
            setSavingId(null)
        }
    }

    if (!applicants.applications.length) return <p>No applications yet.</p>
    return (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>Applicant</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Resume</TableHead>
                    <TableHead>Applied</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {applicants.applications.map(item => (
                    <TableRow key={item._id}>
                        <TableCell>
                            <ApplicantProfile application={item} jobTitle={applicants.title}
                                saving={savingId === item._id} onDecision={statusHandler} />
                        </TableCell>
                        <TableCell>{item.applicant?.email}</TableCell>
                        <TableCell>{item.applicant?.phoneNumber}</TableCell>
                        <TableCell><ResumeLink profile={item.applicant?.profile} /></TableCell>
                        <TableCell className="whitespace-nowrap">{item.createdAt.slice(0, 10)}</TableCell>
                        <TableCell className="capitalize">{item.status}</TableCell>
                        <TableCell className="text-right">
                            <Popover>
                                <PopoverTrigger aria-label={'Actions for ' + item.applicant?.fullname} disabled={!item.applicant || !!savingId}>
                                    <MoreHorizontal />
                                </PopoverTrigger>
                                <PopoverContent className="w-32">
                                    {['accepted', 'rejected'].map(status => (
                                        <button key={status} onClick={() => statusHandler(status, item._id)}
                                            disabled={!!savingId || status === item.status}
                                            className="block py-1 capitalize disabled:opacity-50">{status}</button>
                                    ))}
                                </PopoverContent>
                            </Popover>
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    )
}

export default ApplicantsTable
