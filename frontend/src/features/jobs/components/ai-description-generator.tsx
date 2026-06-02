import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Loader2, Wand2, RefreshCw, Edit3 } from 'lucide-react';
import { aiService, GenerateDescriptionRequest } from '@/features/interview/services/ai-service';
import { JobDescription } from '@/features/jobs/services/job-service';
import { toast } from 'sonner';
import ReactMarkdown from 'react-markdown';

interface AIDescriptionGeneratorProps {
    formData: {
        title: string;
        company_name: string;
        location: string;
        salary?: string;
        job_type: string;
    };
    skills: string[];
    experienceLevel: 'entry' | 'mid' | 'senior';
    description: JobDescription | null;
    onDescriptionChange: (description: JobDescription) => void;
    customRequirements?: string;
    companyDetails?: string;
}

export const AIDescriptionGenerator: React.FC<AIDescriptionGeneratorProps> = ({
    formData,
    skills,
    experienceLevel,
    description,
    onDescriptionChange,
    customRequirements = '',
    companyDetails = ''
}) => {
    const [generating, setGenerating] = useState(false);
    const [editMode, setEditMode] = useState<string | null>(null);
    const [tempEdit, setTempEdit] = useState('');

    const canGenerate = formData.title && formData.company_name && skills.length > 0;

    const handleGenerate = async () => {
        if (!canGenerate) {
            toast.error('Please fill in the job title, company name, and at least one skill');
            return;
        }

        setGenerating(true);
        try {
            const request: GenerateDescriptionRequest = {
                title: formData.title,
                company_name: formData.company_name,
                skills: skills,
                experience_level: experienceLevel,
                job_type: formData.job_type,
                location: formData.location,
                salary: formData.salary,
                custom_requirements: customRequirements,
                company_details: companyDetails,
                industry: description?.industry || "IT",
                resume_threshold: description?.resume_threshold || "none"
            };

            // Generate description using frontend-only template system
            const generatedDescription = aiService.generateFallbackDescription(request);
            onDescriptionChange(generatedDescription);
            toast.success('Job description generated successfully!');
        } catch (error) {
            console.error('Error generating description:', error);
            toast.error('Failed to generate job description. Please try again.');
        } finally {
            setGenerating(false);
        }
    };

    const handleRegenerateSection = async (section: keyof JobDescription) => {
        // For now, regenerate the entire description using frontend-only system
        // In a full implementation, you could have section-specific generation
        await handleGenerate();
    };

    const startEdit = (section: keyof JobDescription, currentValue: string[] | string) => {
        setEditMode(section);
        if (Array.isArray(currentValue)) {
            setTempEdit(currentValue.join('\n'));
        } else {
            setTempEdit(currentValue);
        }
    };

    const saveEdit = (section: keyof JobDescription) => {
        if (!description) return;

        const updatedDescription = { ...description };

        if (section === 'experience' || section === 'industry' || section === 'resume_threshold') {
            updatedDescription[section] = tempEdit;
        } else {
            // For array fields (requirements, responsibilities, benefits)
            updatedDescription[section as keyof Pick<JobDescription, 'requirements' | 'responsibilities' | 'benefits'>] =
                tempEdit.split('\n').filter(line => line.trim());
        }

        onDescriptionChange(updatedDescription);
        setEditMode(null);
        setTempEdit('');
    };

    const cancelEdit = () => {
        setEditMode(null);
        setTempEdit('');
    };

    const renderSection = (
        title: string,
        section: keyof JobDescription,
        content: string[] | string,
        icon: React.ReactNode
    ) => {
        const isEditing = editMode === section;
        const isArray = Array.isArray(content);

        return (
            <Card className="mb-4">
                <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                        <CardTitle className="text-lg flex items-center gap-2">
                            {icon}
                            {title}
                        </CardTitle>
                        <div className="flex gap-2">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => startEdit(section, content)}
                                disabled={generating}
                            >
                                <Edit3 className="h-4 w-4" />
                            </Button>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRegenerateSection(section)}
                                disabled={generating}
                            >
                                <RefreshCw className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    {isEditing ? (
                        <div className="space-y-2">
                            <Textarea
                                value={tempEdit}
                                onChange={(e) => setTempEdit(e.target.value)}
                                placeholder={isArray ? "Enter each item on a new line" : "Enter description"}
                                rows={isArray ? 6 : 3}
                                className="min-h-[120px]"
                            />
                            <div className="flex gap-2">
                                <Button size="sm" onClick={() => saveEdit(section)}>
                                    Save
                                </Button>
                                <Button size="sm" variant="outline" onClick={cancelEdit}>
                                    Cancel
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <div className="prose prose-sm max-w-none">
                            {isArray ? (
                                <ul className="list-disc list-inside space-y-1">
                                    {(content as string[]).map((item, index) => (
                                        <li key={index} className="text-sm text-gray-700">
                                            {item}
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <div className="text-sm text-gray-700 whitespace-pre-wrap">
                                    {content as string}
                                </div>
                            )}
                        </div>
                    )}
                </CardContent>
            </Card>
        );
    };

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Wand2 className="h-5 w-5" />
                        Smart Job Description Generator
                    </CardTitle>
                    <CardDescription>
                        Generate a professional job description based on your job details
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="space-y-4">
                        {/* Generation Info */}
                        <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
                            <Badge variant="outline">Title: {formData.title || 'Not set'}</Badge>
                            <Badge variant="outline">Company: {formData.company_name || 'Not set'}</Badge>
                            <Badge variant="outline">Skills: {skills.length}</Badge>
                            <Badge variant="outline">Level: {experienceLevel}</Badge>
                        </div>

                        {/* Generate Button */}
                        <Button
                            onClick={handleGenerate}
                            disabled={!canGenerate || generating}
                            className="w-full"
                        >
                            {generating ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Generating...
                                </>
                            ) : (
                                <>
                                    <Wand2 className="mr-2 h-4 w-4" />
                                    {description ? 'Regenerate Description' : 'Generate Description'}
                                </>
                            )}
                        </Button>

                        {!canGenerate && (
                            <p className="text-sm text-muted-foreground text-center">
                                Please fill in the job title, company name, and select at least one skill to generate a description
                            </p>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Generated Description Sections */}
            {description && (
                <div className="space-y-4">
                    {/* Industry and Resume Threshold Fields */}
                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-lg flex items-center gap-2">
                                <Badge className="h-4 w-4">S</Badge>
                                Job Settings
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">Industry *</label>
                                    <select
                                        value={description.industry}
                                        onChange={(e) => {
                                            const updatedDescription = { ...description, industry: e.target.value };
                                            onDescriptionChange(updatedDescription);
                                        }}
                                        className="w-full px-3 py-2 text-sm border border-input bg-background rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                                    >
                                        <option value="IT">IT</option>
                                        <option value="BFSI">BFSI (Banking, Finance, Insurance)</option>
                                        <option value="Healthcare">Health Care</option>
                                        <option value="Education">Education</option>
                                        <option value="Sales_Marketing">Sales & Marketing</option>
                                        <option value="Government">Government</option>
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                        <label className="text-sm font-medium">Resume Threshold</label>
                                        <span className="text-xs text-muted-foreground cursor-help" title="Threshold value for the resume to allow interview">
                                            (i)
                                        </span>
                                    </div>
                                    <select
                                        value={description.resume_threshold}
                                        onChange={(e) => {
                                            const updatedDescription = { ...description, resume_threshold: e.target.value };
                                            onDescriptionChange(updatedDescription);
                                        }}
                                        className="w-full px-3 py-2 text-sm border border-input bg-background rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                                    >
                                        <option value="none">None</option>
                                        <option value="40">40&gt;</option>
                                        <option value="50">50&gt;</option>
                                        <option value="60">60&gt;</option>
                                        <option value="70">70&gt;</option>
                                        <option value="80">80&gt;</option>
                                    </select>
                                    <p className="text-xs text-muted-foreground">
                                        Threshold value for the resume to allow interview
                                    </p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {renderSection(
                        'Job Requirements',
                        'requirements',
                        description.requirements,
                        <Badge className="h-4 w-4">R</Badge>
                    )}

                    {renderSection(
                        'Responsibilities',
                        'responsibilities',
                        description.responsibilities,
                        <Badge className="h-4 w-4">T</Badge>
                    )}

                    {renderSection(
                        'Benefits & Perks',
                        'benefits',
                        description.benefits,
                        <Badge className="h-4 w-4">B</Badge>
                    )}

                    {renderSection(
                        'Experience Level',
                        'experience',
                        description.experience,
                        <Badge className="h-4 w-4">E</Badge>
                    )}
                </div>
            )}
        </div>
    );
};
