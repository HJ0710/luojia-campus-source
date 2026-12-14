#!/bin/bash
#SBATCH -M priv
#SBATCH -p priv_v100x4
#SBATCH --gres=gpu:1
#SBATCH -c 4
#SBATCH --nodes=1
#SBATCH --ntasks=1
#SBATCH --time=00:20:00
#SBATCH --job-name=luojia-light
#SBATCH --output=job-%j.log
#SBATCH --error=job-%j.err

set -euo pipefail
[[ "${SLURM_JOB_PARTITION:-}" = priv_v100x4 ]]
[[ -n "${SLURM_JOB_ID:-}" ]]
cd "$SLURM_SUBMIT_DIR"
# Use the lab's existing PyTorch distribution. No installs on the login node.
export OMP_NUM_THREADS=2
export OPENBLAS_NUM_THREADS=1
export MKL_NUM_THREADS=1
export PYTHONDONTWRITEBYTECODE=1
exec "/project/$USER/envs/shuttercalib-py310/bin/python" -u bake.py \
    --input surface.npz --output light.npz --tile 384 --device cuda --quality full
