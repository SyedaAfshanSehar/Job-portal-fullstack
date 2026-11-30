from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from .models import Job, Application, SavedJob
from .serializers import (
    EmployerJobSerializer,
    JobSerializer,
    ApplicationSerializer,
    RegisterSerializer,
    SavedJobCreateSerializer,
)
from .permissions import IsAdminOrReadOnly, IsApplicant


@api_view(["GET", "POST"])
@permission_classes([IsAdminOrReadOnly])
def job_list(request):

    if request.method == "GET":
        jobs = Job.objects.all()
        serializer = JobSerializer(jobs, many=True)
        return Response(serializer.data)

    elif request.method == "POST":

        serializer = JobSerializer(data=request.data)

        if serializer.is_valid():
            serializer.save(owner=request.user)
            return Response(serializer.data, status=status.HTTP_201_CREATED)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(["DELETE"])
@permission_classes([IsAdminUser])
def delete_job(request, id):

    job = get_object_or_404(Job, id=id, owner=request.user)
    job.delete()

    return Response({"message": "Job deleted"})


@api_view(["PUT"])
@permission_classes([IsAdminUser])
def update_job(request, id):

    job = get_object_or_404(Job, id=id, owner=request.user)

    serializer = JobSerializer(job, data=request.data)

    if serializer.is_valid():
        serializer.save()
        return Response(serializer.data)

    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(["GET"])
def job_detail(request, id):

    job = get_object_or_404(Job, id=id)

    serializer = JobSerializer(job)

    return Response(serializer.data)

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def apply_job(request):

    data = request.data.copy()
    serializer = ApplicationSerializer(data=data)

    if serializer.is_valid():
        serializer.save(user=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

@api_view(["POST"])
def register_user(request):
    serializer = RegisterSerializer(data=request.data)

    if serializer.is_valid():
        serializer.save()
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def profile(request):
    return Response({
        "id": request.user.id,
        "username": request.user.username,
        "email": request.user.email,
        "is_staff": request.user.is_staff,
    })

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def applications(request):
    applications = Application.objects.filter(user=request.user)
    serializer = ApplicationSerializer(applications, many=True)
    return Response(serializer.data)


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated, IsApplicant])
def saved_jobs(request):
    if request.method == "GET":
        jobs = Job.objects.filter(
            saved_by__user=request.user
        ).order_by("-saved_by__created_at", "-id")
        serializer = JobSerializer(jobs, many=True)
        return Response(serializer.data)

    serializer = SavedJobCreateSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    saved_job, created = SavedJob.objects.get_or_create(
        user=request.user,
        job=serializer.validated_data["job"],
    )
    response_serializer = JobSerializer(saved_job.job)
    return Response(
        response_serializer.data,
        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
    )


@api_view(["DELETE"])
@permission_classes([IsAuthenticated, IsApplicant])
def remove_saved_job(request, job_id):
    saved_job = get_object_or_404(
        SavedJob,
        user=request.user,
        job_id=job_id,
    )
    saved_job.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET"])
@permission_classes([IsAdminUser])
def employer_jobs(request):
    jobs = (
        Job.objects.filter(owner=request.user)
        .prefetch_related("application_set")
        .order_by("-posted_date", "-id")
    )
    serializer = EmployerJobSerializer(jobs, many=True)
    return Response(serializer.data)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def application_resume(request, id):
    application = get_object_or_404(Application, id=id)
    is_applicant = application.user_id == request.user.id
    is_job_owner = (
        request.user.is_staff and application.job.owner_id == request.user.id
    )
    if not (is_applicant or is_job_owner):
        raise Http404

    if not application.resume:
        raise Http404("Resume not found.")

    return FileResponse(
        application.resume.open("rb"),
        as_attachment=True,
        filename=application.resume.name.rsplit("/", 1)[-1],
    )