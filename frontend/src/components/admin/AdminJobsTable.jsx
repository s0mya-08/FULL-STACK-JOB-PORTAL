import { useState } from 'react'
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '../ui/table'
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover'
import { Edit2, Trash2, MoreHorizontal } from 'lucide-react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogFooter } from '../ui/dialog'
import { Button } from '../ui/button'
import { toast } from 'sonner'
import { JOB_API_END_POINT } from '@/utils/constant'
import axios from 'axios'

const applicantsPath = jobId => `/admin/jobs/${jobId}/applicants`

const AdminJobsTable = ({ onEdit, onDeleted }) => {
    const { allAdminJobs, searchJobByText } = useSelector(store => store.job)
    const [menuId, setMenuId] = useState(null)
    const [pendingDelete, setPendingDelete] = useState(null)
    const [deleting, setDeleting] = useState(false)
    const query = searchJobByText.trim().toLowerCase()
    const filterJobs = allAdminJobs.filter(job =>
        job.title.toLowerCase().includes(query) || job.company?.name?.toLowerCase().includes(query)
    )

    const deleteJob = async () => {
        if (!pendingDelete || deleting) return
        setDeleting(true)
        try {
            await axios.delete(JOB_API_END_POINT + '/' + pendingDelete._id, { withCredentials: true })
            onDeleted(pendingDelete._id)
            setPendingDelete(null)
            toast.success('Job deleted.')
        } catch (error) {
            toast.error(error.response?.data?.message || 'Could not delete this job.')
        } finally {
            setDeleting(false)
        }
    }

    return (
        <div>
            <Table>
                <TableCaption>Recently posted jobs</TableCaption>
                <TableHeader>
                    <TableRow>
                        <TableHead>Company Name</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Applicants</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {
                        filterJobs?.map((job) => (
                            <TableRow key={job._id}>
                                <TableCell>{job?.company?.name}</TableCell>
                                <TableCell>{job?.title}</TableCell>
                                <TableCell>{job?.createdAt.split("T")[0]}</TableCell>
                                <TableCell>
                                    <Link
                                        to={applicantsPath(job._id)}
                                        className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium hover:underline focus-visible:ring-2 focus-visible:ring-purple-500 ${
                                            job.applications?.length ? 'bg-purple-50 text-[#6A38C2]' : 'bg-gray-100 text-gray-600'
                                        }`}
                                    >
                                        Applicants: {job.applications?.length ?? 0}
                                        <span className="sr-only"> for {job.title}</span>
                                    </Link>
                                </TableCell>
                                <TableCell className="text-right cursor-pointer">
                                    <Popover open={menuId === job._id} onOpenChange={open => setMenuId(open ? job._id : null)}>
                                        <PopoverTrigger aria-label={`Actions for ${job.title}`}><MoreHorizontal /></PopoverTrigger>
                                        <PopoverContent align="end" className="w-36 p-1">
                                            <button className="flex w-full items-center gap-2 rounded p-2 text-sm hover:bg-gray-100"
                                                onClick={() => onEdit(job)}>
                                                <Edit2 size={16} /> Edit
                                            </button>
                                            <button className="flex w-full items-center gap-2 rounded p-2 text-sm text-red-700 hover:bg-red-50"
                                                onClick={() => { setMenuId(null); setPendingDelete(job) }}>
                                                <Trash2 size={16} /> Delete
                                            </button>
                                        </PopoverContent>
                                    </Popover>
                                </TableCell>
                            </TableRow>

                        ))
                    }
                </TableBody>
            </Table>
            <Dialog open={!!pendingDelete} onOpenChange={open => { if (!open && !deleting) setPendingDelete(null) }}>
                <DialogContent>
                    <DialogTitle>Delete “{pendingDelete?.title}”?</DialogTitle>
                    <DialogDescription>
                        This removes the job from your dashboard and stops new applications. Existing application records are kept.
                    </DialogDescription>
                    <DialogFooter>
                        <Button variant="outline" disabled={deleting} onClick={() => setPendingDelete(null)}>Cancel</Button>
                        <Button variant="destructive" disabled={deleting} onClick={deleteJob}>
                            {deleting ? 'Deleting…' : 'Delete job'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}

export default AdminJobsTable